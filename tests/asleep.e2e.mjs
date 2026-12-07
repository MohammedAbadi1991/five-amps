// What the app does when the backend was asleep and did not answer in time.
//
// On the Basic plan a backend goes idle after 5 quiet minutes. On 7 December 2026 the gateway in
// front of a backend that had been quiet for about 10 minutes answered a sign-up with HTTP 504
// ("The backend did not answer in time") instead of waiting for it. This script checks that the
// app treats that answer as "not reached yet, ask again" and never as an error on the screen.
//
// The backend is awake while this runs, so every 504 here is a SIMULATION: the test answers the
// chosen request itself, in the browser, with the status the gateway used. Nothing here measures
// how long a real wake-up takes; scripts/measure-wake.mjs does that.
//
//   node tests/asleep.e2e.mjs <app url>
//
// It needs Microsoft Edge or Chrome on this machine (set E2E_CHANNEL=chrome for Chrome)
// and signs up three users with @example.com addresses, printed at the end. Delete them:
//   aws amplifygen3 backend user delete --env preview --email <email> --yes
import { randomBytes } from 'node:crypto'
import { chromium } from 'playwright-core'

const [appUrl] = process.argv.slice(2)
if (!appUrl) {
  console.error('usage: node tests/asleep.e2e.mjs <app url>')
  process.exit(2)
}
const base = appUrl.replace(/\/$/, '')
const run = randomBytes(4).toString('hex')
const emails = { aya: `fiveamps-asleep-${run}-a@example.com`, chadi: `fiveamps-asleep-${run}-c@example.com`, dana: `fiveamps-asleep-${run}-d@example.com` }
const passwords = { aya: randomBytes(12).toString('base64url'), chadi: randomBytes(12).toString('base64url'), dana: randomBytes(12).toString('base64url') }
let passed = 0
let failed = 0
function check(name, ok, detail) {
  if (ok) {
    passed++
    console.log(`  ok    ${name}`)
  } else {
    failed++
    console.log(`  FAIL  ${name}${detail === undefined || detail === null ? '' : '  -> ' + JSON.stringify(detail)}`)
  }
}
/** True when the locator becomes visible in time. */
const appears = (locator, timeout = 15000) =>
  locator
    .first()
    .waitFor({ state: 'visible', timeout })
    .then(() => true)
    .catch(() => false)

const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? 'msedge', headless: !process.env.E2E_HEADED })
const problems = []
// Lines a browser is expected to print once each: its own note about an answer the test faked,
// or about a refusal the scenario calls for.
const expected = []
async function phone(who) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'en-GB' })
  const page = await context.newPage()
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    const at = expected.findIndex((e) => e.test(m.text()))
    if (at >= 0) expected.splice(at, 1)
    else problems.push(`${who}: ${m.text()}`)
  })
  page.on('pageerror', (e) => problems.push(`${who}: PAGE ERROR ${e.message}`))
  return { context, page }
}
const tab = (page, name) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click()
const tile = (page, name) => page.locator('.tile', { hasText: name })
const status = (page) => page.locator('.status')
const formErrors = (page) => page.locator('.form-error').allTextContents()

async function fillAccount(page, name, who) {
  if (name) await page.getByLabel('Your first name').fill(name)
  await page.getByLabel('Email').fill(emails[who])
  await page.getByLabel('Password').fill(passwords[who])
  await page.locator('form button[type=submit]').click()
}

/** The gateway's answer for a backend that did not wake in time, with the words it used on 7 December 2026. */
async function answer504(route) {
  expected.push(/status of 504/)
  await route
    .fulfill({
      status: 504,
      headers: {
        'content-type': 'application/json',
        'access-control-allow-origin': route.request().headers().origin ?? new URL(base).origin,
        'access-control-allow-credentials': 'true',
      },
      body: JSON.stringify({ message: 'The backend did not answer in time (HTTP 504). The request may have been applied: check before resending a write. Request ID: simulated.' }),
    })
    .catch(() => {})
}

/**
 * Gives the next request that matches the pattern a 504. Later requests go through untouched.
 * With `reach`, the request is sent to the backend first: the change is made and only the answer is lost.
 * Resolves to a function that tells how many answers were faked (0 or 1).
 */
async function asleepOnce(page, pattern, { reach = false } = {}) {
  let count = 0
  await page.route(pattern, async (route) => {
    if (count > 0 || route.request().method() === 'OPTIONS') return route.fallback()
    count++
    if (reach) await route.fetch()
    await answer504(route)
  })
  return () => count
}

/** Gives every request that matches the pattern a 504 for the next `ms` milliseconds. Resolves to a counter. */
async function asleepFor(page, pattern, ms) {
  const until = Date.now() + ms
  let count = 0
  await page.route(pattern, async (route) => {
    if (Date.now() > until || route.request().method() === 'OPTIONS') return route.fallback()
    count++
    await answer504(route)
  })
  return () => count
}

/** Every request to the backend's sign-in and data routes, which are on another origin than the app. */
const toBackend = (url) => url.origin !== new URL(base).origin && (url.pathname.startsWith('/auth/') || url.pathname.startsWith('/rest/'))

/** Runs one scenario. A scenario that breaks is one failure, and the ones after it still run. */
async function scenario(title, steps) {
  console.log(title)
  try {
    await steps()
  } catch (error) {
    failed++
    console.log(`  FAIL  this scenario stopped: ${error.message.split('\n')[0]}`)
  }
}

const A = await phone('Aya')
const C = await phone('Chadi')
const D = await phone('Dana')
console.log(`App: ${appUrl}\nRun: ${run}\nEvery 504 below is given by this test, not by the backend.\n`)

let code = ''
await scenario('Aya shares a sample home (nothing is faked yet)', async () => {
  await A.page.goto(appUrl, { waitUntil: 'networkidle' })
  await A.page.getByRole('button', { name: 'Try a sample home' }).click()
  await tab(A.page, 'Home')
  await A.page.getByRole('button', { name: 'Share with my family' }).click()
  await fillAccount(A.page, 'Aya', 'aya')
  await A.page.getByRole('button', { name: 'Share the board' }).click()
  await appears(A.page.getByText('The board is shared.'))
  const shown = (await A.page.locator('.invite__code', { hasText: /[A-Z0-9]{5}-[A-Z0-9]{5}/ }).textContent({ timeout: 15000 }).catch(() => ''))?.trim() ?? ''
  check('the home is shared', /^[A-Z0-9]{5}-[A-Z0-9]{5}$/.test(shown) && (await appears(status(A.page).getByText('shared · up to date'))), shown)
  code = shown.replace('-', '')
})

if (code) {
  await scenario('Aya reloads, and for 6 seconds every answer from the backend is a 504', async () => {
    const faked = await asleepFor(A.page, toBackend, 6000)
    await A.page.reload({ waitUntil: 'domcontentloaded' })
    const kept = await appears(A.page.locator('.topbar__title strong', { hasText: 'Sample home' }))
    check('she is still signed in, with her home on the screen', kept && faked() > 0, { faked: faked(), status: await status(A.page).textContent().catch(() => null) })
    check('the board catches up by itself', await appears(status(A.page).getByText('shared · up to date'), 40000))
    await tab(A.page, 'Home')
    await appears(A.page.getByRole('heading', { name: 'Boards' }))
    const listed = await A.page
      .locator('li.row', { has: A.page.getByText('shared home', { exact: true }) })
      .first()
      .waitFor({ state: 'visible', timeout: 40000 })
      .then(() => A.page.locator('li.row', { has: A.page.getByText('shared home', { exact: true }) }).count())
      .catch(() => 0)
    check('and her Home tab lists the home again', listed === 1, `${listed} rows`)
    await tab(A.page, 'Board')
  })

  await scenario('Chadi signs up; the account is made, but the answer he gets is a 504', async () => {
    await C.page.goto(`${base}/?join=${code}`, { waitUntil: 'networkidle' })
    const faked = await asleepOnce(C.page, '**/auth/sign-up/email', { reach: true })
    await fillAccount(C.page, 'Chadi', 'chadi')
    check('he is signed in all the same, and the join dialog follows', (await appears(C.page.getByLabel('Home code'), 30000)) && faked() === 1, { faked: faked() })
    check('with no error on the screen', (await formErrors(C.page)).length === 0, await formErrors(C.page))
    await C.page.getByRole('button', { name: 'Join', exact: true }).click({ timeout: 10000 })
    check('he joins the home', (await appears(C.page.getByText('You are in.'))) && (await appears(C.page.locator('.topbar__title strong', { hasText: 'Sample home' }))))
  })

  await scenario('Dana signs up; her request gets a 504 and never reaches the backend', async () => {
    await D.page.goto(`${base}/?join=${code}`, { waitUntil: 'networkidle' })
    const faked = await asleepOnce(D.page, '**/auth/sign-up/email')
    // The app first tries to sign in, in case the account was made; the backend rightly says no.
    expected.push(/status of 401/)
    await fillAccount(D.page, 'Dana', 'dana')
    check('the app asks again by itself, and she is signed in', (await appears(D.page.getByLabel('Home code'), 30000)) && faked() === 1, { faked: faked() })
    check('with no error on the screen', (await formErrors(D.page)).length === 0, await formErrors(D.page))
    await D.page.getByRole('button', { name: 'Join', exact: true }).click({ timeout: 10000 })
    check('she joins the home', await appears(D.page.getByText('You are in.')))
  })

  await scenario('Dana signs out and in again; her sign-in gets a 504', async () => {
    await tab(D.page, 'Home')
    await D.page.getByRole('button', { name: 'Sign out' }).click({ timeout: 10000 })
    await D.page.goto(`${base}/?join=${code}`, { waitUntil: 'networkidle' })
    await D.page.getByRole('tab', { name: 'Sign in' }).click({ timeout: 10000 })
    const faked = await asleepOnce(D.page, '**/auth/sign-in/email')
    await fillAccount(D.page, null, 'dana')
    check('the app asks again by itself, and she is signed in', (await appears(D.page.getByLabel('Home code'), 30000)) && faked() === 1, { faked: faked() })
    check('with no error on the screen', (await formErrors(D.page)).length === 0, await formErrors(D.page))
  })

  await scenario('Chadi switches the washing machine on, and that request gets a 504', async () => {
    await tab(C.page, 'Board')
    await tile(C.page, 'Washing machine, cold wash').click({ timeout: 10000 })
    await appears(C.page.getByText(/^It fits\./))
    const faked = await asleepOnce(C.page, '**/rpc/turn_on*')
    await C.page.getByRole('button', { name: 'Switch on', exact: true }).click({ timeout: 10000 })
    check('his tap is kept and sent again: Aya sees it on, with his name', (await appears(A.page.locator('.tile.is-on', { hasText: 'Chadi' }), 30000)) && faked() === 1, { faked: faked() })
    check('and nothing is left waiting on his phone', (await appears(status(C.page).getByText('shared · up to date'), 30000)) && (await C.page.getByText('waiting to send').count()) === 0)
  })

  await scenario('Aya’s board asks for changes, and that request gets a 504', async () => {
    const faked = await asleepOnce(A.page, '**/rpc/get_board*')
    // A touch makes the board ask again within 4 seconds.
    await A.page.mouse.click(195, 12)
    check('her board says it is showing a copy', (await appears(status(A.page).getByText(/offline · copy from/), 30000)) && faked() === 1, { faked: faked(), status: await status(A.page).textContent().catch(() => null) })
    check('and is up to date again at the next try', await appears(status(A.page).getByText('shared · up to date'), 30000))
  })

  await scenario('Aya deletes the home', async () => {
    await tab(A.page, 'Home')
    await A.page.getByRole('button', { name: 'Delete this home' }).click({ timeout: 10000 })
    await A.page.getByRole('button', { name: 'Delete for everyone' }).click({ timeout: 10000 })
    check('the home is gone from Chadi’s phone too', await appears(C.page.getByRole('button', { name: 'Try a sample home' }), 40000))
  })
}

check('no other errors in any browser console', problems.length === 0, problems.slice(0, 6))
await browser.close()

console.log(`\n${passed} passed, ${failed} failed`)
console.log('Test users to delete:')
for (const e of Object.values(emails)) console.log('  ' + e)
process.exit(failed ? 1 : 0)
