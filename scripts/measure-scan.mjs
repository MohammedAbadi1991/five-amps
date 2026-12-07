// Measures the label reader on a set of photos whose true values are known.
//
//   node scripts/measure-scan.mjs <app url> <manifest.json> [results.json]
//
// <app url> is the site whose /api/scan to call (http://127.0.0.1:8787 for a local server).
// The manifest is an array of { n, file, printed_watts, printed_amps, printed_volts, is_rating_plate }.
// Each photo is first shrunk in a real browser with the same steps as src/lib/scan.ts (longest side
// 1568 px at most, JPEG quality 0.85), so the model gets the bytes it would get from the app.
// The expected values are fixed in the manifest before the run and are not changed after it.
//
// The backend allows 10 scans per person per day, so the script signs up one test user per
// 10 photos (@example.com addresses) and prints them at the end, to be deleted:
//   aws amplifygen3 backend user delete --env preview --email <email> --yes
import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { createClient } from '@aws-amplifygen3/backend-client-js'
import { chromium } from 'playwright-core'

const [appUrl, manifestPath, resultsPath] = process.argv.slice(2)
if (!appUrl || !manifestPath) {
  console.error('usage: node scripts/measure-scan.mjs <app url> <manifest.json> [results.json]')
  process.exit(2)
}
const env = { ...process.env }
try {
  for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const at = line.indexOf('=')
    if (at > 0 && !(line.slice(0, at) in env)) env[line.slice(0, at)] = line.slice(at + 1)
  }
} catch {
  // the two values must then be in the environment
}
const backendUrl = env.AMPLIFY_BACKEND_URL
const key = env.AMPLIFY_BACKEND_PUBLISHABLE_KEY
if (!backendUrl || !key) throw new Error('AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY are needed')

const photos = JSON.parse(readFileSync(manifestPath, 'utf8'))
const run = randomBytes(4).toString('hex')
const emails = []

async function newToken(i) {
  const client = createClient(backendUrl, key)
  const email = `fiveamps-scan-${run}-${i}@example.com`
  const { data, error } = await client.auth.signUp.email({ email, password: randomBytes(18).toString('base64url'), name: 'Scan test' })
  if (error || !data?.session) throw new Error(`sign-up failed: ${error?.message}`)
  emails.push(email)
  return data.session.access_token
}

const browser = await chromium.launch({ channel: 'msedge', headless: true })
const page = await browser.newPage()

/** The same steps as toJpegBase64() in src/lib/scan.ts, run in a browser. */
async function asTheAppSendsIt(path) {
  return page.evaluate(async (original) => {
    const MAX_SIDE = 1568
    const bytes = Uint8Array.from(atob(original), (c) => c.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes]))
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    const out = new Uint8Array(await blob.arrayBuffer())
    let binary = ''
    for (let i = 0; i < out.length; i += 0x8000) binary += String.fromCharCode(...out.subarray(i, i + 0x8000))
    return { image: btoa(binary), size: `${canvas.width}x${canvas.height}` }
  }, readFileSync(path).toString('base64'))
}

const results = []
let token = null
for (let i = 0; i < photos.length; i++) {
  if (i % 10 === 0) token = await newToken(i / 10)
  const photo = photos[i]
  const { image, size } = await asTheAppSendsIt(photo.file)
  const started = performance.now()
  const response = await fetch(new URL('/api/scan', appUrl), {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ image }),
  })
  const ms = Math.round(performance.now() - started)
  const body = await response.json().catch(() => null)
  const expected = photo.is_rating_plate ? photo.printed_watts : null
  const expectedAmps = photo.is_rating_plate ? photo.printed_amps : null
  let verdict
  if (response.status !== 200) verdict = 'error'
  else if (!photo.is_rating_plate) verdict = body.watts === null && body.amps === null ? 'correct (nothing to read)' : 'WRONG (read a number from a photo that is not a plate)'
  else if (expected !== null) verdict = body.watts === expected ? 'correct' : body.watts === null ? 'missed' : 'WRONG'
  else if (expectedAmps !== null) verdict = body.amps === expectedAmps ? 'correct' : body.amps === null ? 'missed' : 'WRONG'
  else verdict = body.watts === null && body.amps === null ? 'correct (nothing to read)' : 'check by hand'
  // The volts are reported next to the verdict, not folded into it: the board asks the user to confirm them.
  const voltsMatch = !photo.is_rating_plate || response.status !== 200 ? null : (body.volts ?? null) === (photo.printed_volts ?? null)
  // The amps likewise: they count against the reader when the plate prints them and the answer differs,
  // or when the plate prints none and the answer has some.
  const ampsMatch = !photo.is_rating_plate || response.status !== 200 ? null : (body.amps ?? null) === (photo.printed_amps ?? null)
  results.push({ n: photo.n, status: response.status, ms, sent: size, kb: Math.round((image.length * 3) / 4 / 1024), expected_watts: expected, expected_amps: expectedAmps, expected_volts: photo.is_rating_plate ? (photo.printed_volts ?? null) : null, got: body, verdict, volts_match: voltsMatch, amps_match: ampsMatch })
  console.log(`${photo.n}  ${String(response.status).padEnd(4)} ${String(ms).padStart(5)} ms  ${size}  expected ${expected ?? expectedAmps + ' A'} -> got ${body?.watts ?? null} W / ${body?.amps ?? null} A / ${body?.volts ?? null} V  ${verdict}${voltsMatch === false ? '  (volts differ: expected ' + photo.printed_volts + ')' : ''}`)
}
await browser.close()

const ok = results.filter((r) => r.status === 200)
const times = ok.map((r) => r.ms).sort((a, b) => a - b)
const summary = {
  photos: results.length,
  correct: results.filter((r) => r.verdict.startsWith('correct')).length,
  missed: results.filter((r) => r.verdict === 'missed').length,
  wrong: results.filter((r) => r.verdict.startsWith('WRONG')).length,
  errors: results.filter((r) => r.verdict === 'error').length,
  volts_differ: results.filter((r) => r.volts_match === false).length,
  amps_differ: results.filter((r) => r.amps_match === false).length,
  median_ms: times.length ? times[Math.floor(times.length / 2)] : null,
  slowest_ms: times.length ? times[times.length - 1] : null,
}
console.log('\n' + JSON.stringify(summary, null, 2))
if (resultsPath) writeFileSync(resultsPath, JSON.stringify({ app: appUrl, at: new Date().toISOString(), summary, results }, null, 2) + '\n')
console.log('Test users to delete:')
for (const e of emails) console.log('  ' + e)
