// Measures what a board costs the backend: how many requests it makes and how many
// backend capacity unit hours (BCU-hours) Amplify meters for it.
//
//   node scripts/measure-bcu.mjs <app> <env> <branch> <site url> <env file> <out.csv> [minutes per phase]
//
// <env file> holds AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY of that app, as written by
//   aws amplifygen3 var download <env file> --env <env> --app <app>
// Run it against an app that nothing else is using, or the numbers mean nothing.
// Phases, each <minutes per phase> long (default 30):
//   quiet-1   nothing touches the backend
//   board     the real app is open in a browser with a shared board, and nobody touches it
//             (it checks every 4 s for 90 s, then every 20 s, and stops after 10 minutes)
//   quiet-2   nothing
//   naive     a client asks for the board every 4 seconds, as a board that never slows down would
//   tail      nothing, 3 phases long, because the meter runs behind (75 to 90 minutes when I ran
//             it, so keep reading the figure for a while after the script ends)
// Every 5 minutes it writes one line to the CSV with the branch's usage as
// "aws amplifygen3 branch get" reports it, and the requests counted in that phase.
//
// It signs up two users with @example.com addresses and prints them at the end.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { createClient } from '@aws-amplifygen3/backend-client-js'
import { chromium } from 'playwright-core'

const [app, env, branch, siteUrl, envFile, out, minutesArg] = process.argv.slice(2)
if (!out) {
  console.error('usage: node scripts/measure-bcu.mjs <app> <env> <branch> <site url> <env file> <out.csv> [minutes per phase]')
  process.exit(2)
}
const vars = Object.fromEntries(
  readFileSync(envFile, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.includes('='))
    .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
)
const backendUrl = vars.AMPLIFY_BACKEND_URL
const key = vars.AMPLIFY_BACKEND_PUBLISHABLE_KEY
if (!backendUrl || !key) throw new Error('the env file needs AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY')
const PHASE_MS = Number(minutesArg ?? 30) * 60_000
const SAMPLE_MS = 5 * 60_000
const run = randomBytes(4).toString('hex')
const emails = []
let phase = 'start'
let requests = 0

function usage() {
  try {
    const json = execFileSync('aws', ['amplifygen3', 'branch', 'get', '--name', branch, '--env', env, '--app', app, '--output', 'json'], { encoding: 'utf8', shell: process.platform === 'win32' })
    const u = JSON.parse(json).Backend.DatabaseUsage
    return [u.MonthlyBackendCapacityUnitHours, u.SampledAt, u.LastUsedAt, u.Connections]
  } catch (error) {
    return ['error', String(error.message).split('\n')[0].slice(0, 80), '', '']
  }
}
function sample() {
  const line = [new Date().toISOString(), phase, requests, ...usage()].join(',')
  appendFileSync(out, line + '\n')
  console.log(line)
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
/** Runs one phase: samples every 5 minutes until its time is up. */
async function during(name, ms, work) {
  phase = name
  requests = 0
  const end = Date.now() + ms
  let nextSample = Date.now() + SAMPLE_MS
  sample()
  while (Date.now() < end) {
    if (work) await work()
    else await sleep(1000)
    if (Date.now() >= nextSample) {
      sample()
      nextSample += SAMPLE_MS
    }
  }
  sample()
}

writeFileSync(out, 'time,phase,requests_in_phase,bcu_hours_this_month,sampled_at,last_used_at,connections\n')
console.log(`App ${app}, branch ${branch}, ${PHASE_MS / 60000} minutes per phase, run ${run}`)

await during('quiet-1', PHASE_MS)

// The real app, in a browser, with a shared board that nobody touches.
const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? 'msedge', headless: true })
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-GB' })
const page = await context.newPage()
const backendHost = new URL(backendUrl).host
page.on('request', (r) => {
  if (new URL(r.url()).host === backendHost) requests++
})
phase = 'board-setup'
await page.goto(siteUrl, { waitUntil: 'networkidle' })
await page.getByRole('button', { name: 'Try a sample home' }).click()
await page.getByRole('navigation').getByRole('button', { name: 'Home', exact: true }).click()
await page.getByRole('button', { name: 'Share with my family' }).click()
emails.push(`fiveamps-meter-${run}-a@example.com`)
await page.getByLabel('Your first name').fill('Meter')
await page.getByLabel('Email').fill(emails[0])
await page.getByLabel('Password').fill(randomBytes(12).toString('base64url'))
await page.locator('form button[type=submit]').click()
await page.getByRole('button', { name: 'Share the board' }).click()
await page.locator('.invite__code').waitFor({ timeout: 20000 })
await page.getByRole('navigation').getByRole('button', { name: 'Board', exact: true }).click()
console.log(`board shared after ${requests} requests; from here nobody touches it`)
await during('board', PHASE_MS)
const statusText = await page.locator('.status').textContent()
console.log(`status of the untouched board at the end: ${statusText}`)
appendFileSync(out, `${new Date().toISOString()},board-end-status,${JSON.stringify(statusText)},,,,\n`)
await browser.close()

await during('quiet-2', PHASE_MS)

// A board that never slows down: one request every 4 seconds.
const client = createClient(backendUrl, key)
emails.push(`fiveamps-meter-${run}-b@example.com`)
const signUp = await client.auth.signUp.email({ email: emails[1], password: randomBytes(18).toString('base64url'), name: 'Naive' })
if (signUp.error) throw new Error('sign-up failed: ' + signUp.error.message)
const home = await client.rpc('create_home', {
  p_name: 'Meter',
  p_member_name: 'Naive',
  p_sources: [{ label: 'Generator', kind: 'generator', limit_amps: 5, volts: 230 }],
  p_appliances: [{ name: 'Fridge', icon: 'fridge', watts: 150, always_on: true, default_minutes: null }],
})
if (home.error) throw new Error('create_home failed: ' + home.error.message)
await during('naive', PHASE_MS, async () => {
  await client.rpc('get_board', { p_home: home.data })
  requests++
  await sleep(4000)
})

await during('tail', PHASE_MS * 3)

console.log('Done. Test users to delete:')
for (const e of emails) console.log('  ' + e)
