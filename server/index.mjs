// The app's only server code: POST /api/scan reads an appliance's rating plate from a photo
// with a model on Amazon Bedrock. Everything else in Five Amps is static files plus the
// Amplify backend's data API, which the browser calls directly.
//
// Deployed, AWS Amplify runs this file (packaged by @aws-amplifygen3/adapter-nodejs) and sets
// HOST, PORT, AMPLIFY_BACKEND_URL, AMPLIFY_BACKEND_PUBLISHABLE_KEY, and, from the Bedrock
// integration, BEDROCK_REGION and BEDROCK_MODEL_ID. It holds no keys.
import { createServer } from 'node:http'
import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock'
import { createClient } from '@aws-amplifygen3/backend-client-js'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'
import { generateText } from 'ai'
import { INSTRUCTIONS, QUESTION, looksLikeImage, parseLabel } from './label.mjs'

const MAX_BODY_BYTES = 3 * 1024 * 1024
const MODEL_TIMEOUT_MS = 25_000

const backendUrl = process.env.AMPLIFY_BACKEND_URL
const publishableKey = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY
const modelId = process.env.BEDROCK_MODEL_ID ?? process.env.AI_MODEL_ID

let model
function getModel() {
  if (!model) {
    const bedrock = createAmazonBedrock({ region: process.env.BEDROCK_REGION, credentialProvider: fromNodeProviderChain() })
    model = bedrock(modelId)
  }
  return model
}

function send(response, status, body) {
  const payload = JSON.stringify(body)
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  response.end(payload)
}

/** Reads a JSON body, refusing anything over the size limit. */
async function readJson(request) {
  const declared = Number(request.headers['content-length'] ?? 0)
  if (declared > MAX_BODY_BYTES) return { tooLarge: true }
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) return { tooLarge: true }
    chunks.push(chunk)
  }
  try {
    return { body: JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  } catch {
    return { body: null }
  }
}

async function scan(request, response) {
  if (!backendUrl || !publishableKey || !modelId) return send(response, 503, { error: 'not_configured' })

  const authorization = request.headers.authorization ?? ''
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : ''
  if (!token) return send(response, 401, { error: 'sign_in' })

  const { body, tooLarge } = await readJson(request)
  if (tooLarge) return send(response, 413, { error: 'too_large' })
  if (!body || typeof body.image !== 'string') return send(response, 400, { error: 'bad_request' })
  const image = Buffer.from(body.image, 'base64')
  const mediaType = looksLikeImage(image)
  if (!mediaType) return send(response, 400, { error: 'not_an_image' })

  // The backend checks the token and counts the scan in one call, as the user:
  // 10 per person and 300 for the whole app in any 24 hours (consume_scan in the migration).
  const asUser = createClient(backendUrl, publishableKey, { webTokenProvider: () => token })
  const allowed = await asUser.rpc('consume_scan')
  if (allowed.error) {
    const status = allowed.error.status ?? allowed.status
    if (status === 401 || status === 403) return send(response, 401, { error: 'sign_in' })
    console.error('consume_scan failed', allowed.error.code, allowed.error.message)
    return send(response, 502, { error: 'backend' })
  }
  if (!allowed.data?.ok) return send(response, 429, { error: 'limit', reason: allowed.data?.reason ?? 'USER_LIMIT' })

  const started = Date.now()
  let result
  try {
    result = await generateText({
      model: getModel(),
      instructions: INSTRUCTIONS,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: QUESTION },
            { type: 'file', data: image, mediaType },
          ],
        },
      ],
      temperature: 0,
      maxOutputTokens: 300,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
    })
  } catch (error) {
    console.error('model call failed', error?.name, error?.message)
    return send(response, 502, { error: 'model' })
  }
  const label = parseLabel(result.text)
  // One line per scan for the logs: sizes and token counts, never the photo or what it said.
  console.log(
    JSON.stringify({
      event: 'scan',
      ms: Date.now() - started,
      image_bytes: image.length,
      input_tokens: result.usage?.inputTokens ?? null,
      output_tokens: result.usage?.outputTokens ?? null,
      read: Boolean(label && (label.watts !== null || label.amps !== null)),
    }),
  )
  if (!label) return send(response, 502, { error: 'model' })
  send(response, 200, { ...label, left: allowed.data.left ?? null })
}

const server = createServer((request, response) => {
  const path = new URL(request.url ?? '/', 'http://localhost').pathname
  if (path === '/api/health' && request.method === 'GET') {
    return send(response, 200, { ok: true, scan: Boolean(backendUrl && publishableKey && modelId) })
  }
  if (path === '/api/scan') {
    if (request.method !== 'POST') return send(response, 405, { error: 'method' })
    scan(request, response).catch((error) => {
      console.error('scan failed', error?.name, error?.message)
      if (!response.headersSent) send(response, 500, { error: 'failed' })
    })
    return
  }
  send(response, 404, { error: 'not_found' })
})

server.listen(Number(process.env.PORT ?? 8787), process.env.HOST ?? '127.0.0.1')
