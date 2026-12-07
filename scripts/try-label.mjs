// Shows what the model answers for one photo, before and after the server's checks.
// For working on the instructions in server/label.mjs; it calls Amazon Bedrock directly, not the app.
//
//   node --env-file=.env.local scripts/try-label.mjs <photo.jpg> [more photos]
//
// Needs BEDROCK_REGION and BEDROCK_MODEL_ID, and AWS credentials that may call the model.
import { readFileSync } from 'node:fs'
import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'
import { generateText } from 'ai'
import { INSTRUCTIONS, QUESTION, looksLikeImage, parseLabel } from '../server/label.mjs'

const files = process.argv.slice(2)
if (files.length === 0 || !process.env.BEDROCK_MODEL_ID) {
  console.error('usage: node --env-file=.env.local scripts/try-label.mjs <photo.jpg> [more photos]')
  process.exit(2)
}
const bedrock = createAmazonBedrock({ region: process.env.BEDROCK_REGION, credentialProvider: fromNodeProviderChain() })
const model = bedrock(process.env.BEDROCK_MODEL_ID)

for (const file of files) {
  const image = readFileSync(file)
  const mediaType = looksLikeImage(image)
  if (!mediaType) {
    console.log(file, '-> not a JPEG, PNG or WebP file')
    continue
  }
  const started = performance.now()
  const result = await generateText({
    model,
    instructions: INSTRUCTIONS,
    messages: [{ role: 'user', content: [{ type: 'text', text: QUESTION }, { type: 'file', data: image, mediaType }] }],
    temperature: 0,
    maxOutputTokens: 300,
    maxRetries: 1,
  })
  console.log(file)
  console.log('  model  :', result.text.replace(/\s+/g, ' '))
  console.log('  checked:', JSON.stringify(parseLabel(result.text)))
  console.log('  tokens :', result.usage.inputTokens, 'in /', result.usage.outputTokens, 'out,', Math.round(performance.now() - started), 'ms')
}
