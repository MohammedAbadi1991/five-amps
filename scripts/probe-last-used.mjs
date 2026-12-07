// Finds out which kind of request Amplify counts as "use" of a backend.
// On the free plan a backend that has not been used for 7 days is paused, so a keep-alive
// has to send a request that moves "Last used". This script sends one kind of request at a
// time to a backend that has been quiet, waits for the next 5-minute usage sample, and
// prints "Last used" before and after.
//
//   node --env-file=<file with AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY> \
//     scripts/probe-last-used.mjs <app> <env> <branch> <site url> [quiet minutes first]
//
// Nothing is written to the backend. The publishable key is not printed.
import { execFileSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

const [app, env, branch, siteUrl, quietArg] = process.argv.slice(2)
const backendUrl = process.env.AMPLIFY_BACKEND_URL
const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY
if (!app || !env || !branch || !siteUrl || !backendUrl || !key) {
  console.error('usage: node --env-file=<env file> scripts/probe-last-used.mjs <app> <env> <branch> <site url> [quiet minutes first]')
  process.exit(2)
}
const WAIT_MS = 7 * 60_000

function usage() {
  const json = execFileSync('aws', ['amplifygen3', 'branch', 'get', '--name', branch, '--env', env, '--app', app, '--output', 'json'], { encoding: 'utf8', shell: process.platform === 'win32' })
  const u = JSON.parse(json).Backend.DatabaseUsage
  return { last_used: u.LastUsedAt, sampled: u.SampledAt, connections: u.Connections }
}
const stamp = () => new Date().toISOString().slice(11, 19) + 'Z'

const steps = [
  ['the site’s own /api/health route (compute only, no database)', () => fetch(new URL('/api/health', siteUrl))],
  ['the backend’s /health route, no key', () => fetch(new URL('/health', backendUrl))],
  ['a Data API read with the publishable key, signed out', () => fetch(new URL('/rest/homes?select=id&limit=1', backendUrl), { headers: { apikey: key } })],
]

const quiet = Number(quietArg ?? 0)
if (quiet > 0) {
  console.log(`${stamp()} waiting ${quiet} min so the backend is quiet first`)
  await sleep(quiet * 60_000)
}
let before = usage()
console.log(`${stamp()} start: ${JSON.stringify(before)}`)
for (const [what, send] of steps) {
  const response = await send()
  console.log(`${stamp()} sent: ${what} -> HTTP ${response.status}`)
  await sleep(WAIT_MS)
  const after = usage()
  console.log(`${stamp()} after 7 min: ${JSON.stringify(after)}  ${after.last_used !== before.last_used ? 'LAST USED MOVED' : 'last used did not move'}`)
  before = after
}
