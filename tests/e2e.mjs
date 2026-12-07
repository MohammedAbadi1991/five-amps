// End-to-end check of a deployed Five Amps, in two real browser windows the size of a phone:
// Aya builds a board and shares it, Bassel joins with the invite link, and both use it.
//
//   node tests/e2e.mjs <app url> [rating-plate photo] [folder for screenshots]
//
// It needs Microsoft Edge or Chrome on this machine (set E2E_CHANNEL=chrome for Chrome)
// and signs up two users with @example.com addresses, printed at the end. Delete them:
//   aws amplifygen3 backend user delete --env preview --email <email> --yes
import { randomBytes } from 'node:crypto'
import { chromium } from 'playwright-core'

const [appUrl, labelPhoto, shotDir] = process.argv.slice(2)
if (!appUrl) {
  console.error('usage: node tests/e2e.mjs <app url> [rating-plate photo] [folder for screenshots]')
  process.exit(2)
}
const run = randomBytes(4).toString('hex')
const emails = { aya: `fiveamps-e2e-${run}-a@example.com`, bassel: `fiveamps-e2e-${run}-b@example.com` }
const measured = {}
let passed = 0
let failed = 0
function check(name, ok, detail) {
  if (ok) {
    passed++
    console.log(`  ok    ${name}`)
  } else {
    failed++
    console.log(`  FAIL  ${name}${detail === undefined ? '' : '  -> ' + JSON.stringify(detail)}`)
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
async function phone(who) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'en-GB' })
  const page = await context.newPage()
  page.on('console', (m) => {
    // A request that fails while the test has cut the connection is expected.
    if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|ERR_NETWORK_CHANGED|ERR_FAILED/.test(m.text())) problems.push(`${who}: ${m.text()}`)
  })
  page.on('pageerror', (e) => problems.push(`${who}: PAGE ERROR ${e.message}`))
  return { context, page }
}
const shot = async (page, name) => {
  if (shotDir) await page.screenshot({ path: `${shotDir}/${name}.png` })
}
const tab = (page, name) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click()
const tile = (page, name) => page.locator('.tile', { hasText: name })
const status = (page) => page.locator('.status')

async function signUp(page, name, email) {
  await page.getByLabel('Your first name').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(randomBytes(12).toString('base64url'))
  await page.locator('form button[type=submit]').click()
}

const A = await phone('Aya')
const B = await phone('Bassel')
console.log(`App: ${appUrl}\nRun: ${run}\n`)

try {
  console.log('Aya opens the app and tries the sample home')
  await A.page.goto(appUrl, { waitUntil: 'networkidle' })
  check('the page carries a Content-Security-Policy', (await A.page.locator('meta[http-equiv="Content-Security-Policy"]').count()) === 1)
  await A.page.getByRole('button', { name: 'Try a sample home' }).click()
  check('the board opens on the device only', await appears(status(A.page).getByText('on this device only')))
  await shot(A.page, 'e2e-01-device-board')

  console.log('Aya shares the board')
  await tab(A.page, 'Home')
  await A.page.getByRole('button', { name: 'Share with my family' }).click()
  check('sharing asks for an account first', await appears(A.page.getByText('Sharing needs an account')))
  await signUp(A.page, 'Aya', emails.aya)
  check('the share dialog follows the sign-up', await appears(A.page.getByRole('button', { name: 'Share the board' })))
  await A.page.getByRole('button', { name: 'Share the board' }).click()
  check('the board is shared', await appears(A.page.getByText('The board is shared.')))
  const shownCode = (await A.page.locator('.invite__code').textContent({ timeout: 15000 }))?.trim() ?? ''
  check('the Home tab shows a 10-character home code', /^[A-Z0-9]{5}-[A-Z0-9]{5}$/.test(shownCode), shownCode)
  check('the status says shared', await appears(status(A.page).getByText('shared · up to date')))
  const code = shownCode.replace('-', '')
  await shot(A.page, 'e2e-02-shared-home')

  console.log('Bassel opens the invite link')
  await B.page.goto(`${appUrl.replace(/\/$/, '')}/?join=${code}`, { waitUntil: 'networkidle' })
  check('the link asks him to sign in or create an account', await appears(B.page.getByText('Joining a home needs an account')))
  check('the code is taken out of the address bar', !B.page.url().includes('join='), B.page.url())
  await signUp(B.page, 'Bassel', emails.bassel)
  check('the join dialog opens with the code filled in', (await appears(B.page.getByLabel('Home code'))) && (await B.page.getByLabel('Home code').inputValue()) === code)
  await B.page.getByRole('button', { name: 'Join', exact: true }).click()
  check('Bassel is in', await appears(B.page.getByText('You are in.')))
  check('he sees the same home', await appears(B.page.locator('.topbar__title strong', { hasText: 'Sample home' })))
  check('with the same appliances', (await tile(B.page, 'Washing machine, cold wash').count()) === 1 && (await tile(B.page, 'Air conditioner').count()) === 1)

  console.log('Aya switches the washing machine on')
  await tab(A.page, 'Board')
  await tile(A.page, 'Washing machine, cold wash').click()
  check('the board says it fits', await appears(A.page.getByText(/^It fits\./)))
  const t0 = Date.now()
  await A.page.getByRole('button', { name: 'Switch on', exact: true }).click()
  const seen = await B.page
    .locator('.tile.is-on', { hasText: 'Washing machine, cold wash' })
    .waitFor({ state: 'visible', timeout: 20000 })
    .then(() => true)
    .catch(() => false)
  measured.aya_to_bassel_ms = Date.now() - t0
  check(`Bassel’s phone shows it on (after ${measured.aya_to_bassel_ms} ms)`, seen)
  check('with her name on it', seen && /Aya/.test((await tile(B.page, 'Washing machine, cold wash').textContent()) ?? ''))
  await shot(B.page, 'e2e-03-bassel-sees-washer')

  console.log('Bassel wants the air conditioner: it does not fit on 5 A while the washing machine runs')
  check('his tile already warns', /would go .* A over/.test((await tile(B.page, 'Air conditioner').textContent()) ?? ''), await tile(B.page, 'Air conditioner').textContent())
  await tile(B.page, 'Air conditioner').click()
  check('the board says it does not fit', await appears(B.page.getByRole('heading', { name: 'Air conditioner (9,000 Btu/h) does not fit now' })))
  check('and offers to switch the washing machine off', await appears(B.page.getByRole('button', { name: /Washing machine, cold wash \(2\.2 A\)/ })))
  await shot(B.page, 'e2e-04-blocked')
  await B.page.getByRole('button', { name: 'OK, I will wait' }).click()
  check('the air conditioner stays off for both', (await tile(A.page, 'Air conditioner').getAttribute('aria-pressed')) === 'false' && (await tile(B.page, 'Air conditioner').getAttribute('aria-pressed')) === 'false')

  console.log('History counts the wait')
  await tab(A.page, 'History')
  check('Aya’s History says the board said "wait" once', await appears(A.page.getByText('The board said "wait" in the last 7 days: 1')))
  check('and names who waited for what', await appears(A.page.getByText('Air conditioner (9,000 Btu/h) did not fit, Bassel waited')))
  await shot(A.page, 'e2e-05-history')
  await tab(A.page, 'Board')

  console.log('State power comes back: Aya taps the source switch')
  await A.page.locator('.source', { hasText: 'State power' }).click()
  check('Bassel’s limit becomes 15 A', await appears(B.page.locator('.source.is-active', { hasText: 'State power' }), 20000))
  await tile(B.page, 'Air conditioner').click()
  check('now the air conditioner fits', await appears(B.page.getByText(/^It fits\./)))
  await B.page.getByRole('button', { name: 'Switch on', exact: true }).click()
  check('Aya sees the air conditioner on', await appears(A.page.locator('.tile.is-on', { hasText: 'Air conditioner' }), 20000))

  console.log('Bassel loses his connection and switches the air conditioner off')
  await B.context.setOffline(true)
  await tile(B.page, 'Air conditioner').click()
  check('the tap waits to be sent', await appears(B.page.getByText('1 waiting to send')))
  check('the status says offline', /offline/.test((await status(B.page).textContent()) ?? ''), await status(B.page).textContent())
  await shot(B.page, 'e2e-06-offline')
  await B.context.setOffline(false)
  const t1 = Date.now()
  const sent = await B.page
    .getByText('1 waiting to send')
    .waitFor({ state: 'hidden', timeout: 40000 })
    .then(() => true)
    .catch(() => false)
  measured.resend_after_reconnect_ms = Date.now() - t1
  check(`back online, the tap is sent (after ${measured.resend_after_reconnect_ms} ms)`, sent)
  check('Aya sees the air conditioner off', await appears(A.page.locator('.tile.is-off', { hasText: 'Air conditioner' }), 20000))

  if (labelPhoto) {
    console.log('Aya adds an appliance from a photo of its rating plate')
    await tab(A.page, 'Appliances')
    await A.page.getByRole('button', { name: 'Add', exact: true }).click()
    const t2 = Date.now()
    await A.page.locator('input[type=file]').setInputFiles(labelPhoto)
    const read = await appears(A.page.locator('.scan__result'), 45000)
    measured.label_read_ms = Date.now() - t2
    // The app wraps "1000 W, 220 V" in direction marks for right-to-left languages; they are not part of the text.
    const result = (read ? ((await A.page.locator('.scan__result').textContent()) ?? '') : ((await A.page.locator('.form-error').textContent().catch(() => '')) ?? '')).replace(/[⁦⁩]/g, '')
    check(`the label is read (after ${measured.label_read_ms} ms)`, read && /Read from the label: \d+ W/.test(result), result)
    measured.label_result = result
    const watts = await A.page.getByLabel('Watts').inputValue()
    check('the watts field is filled in from the label', /^\d+$/.test(watts), watts)
    await shot(A.page, 'e2e-07-label-read')
    await A.page.getByLabel('Name', { exact: true }).fill('From a label')
    await A.page.getByRole('button', { name: 'Save', exact: true }).click()
    await tab(A.page, 'Board')
    check('Bassel gets the new appliance', await appears(tile(B.page, 'From a label'), 30000))
  }

  console.log('Bassel reads the board in Arabic')
  await tab(B.page, 'Home')
  await appears(B.page.getByRole('heading', { name: 'Boards' }))
  const listed = await B.page.locator('li.row', { has: B.page.getByText('shared home', { exact: true }) }).count()
  check('his Home tab lists the shared home once', listed === 1, `${listed} rows`)
  await B.page.getByRole('button', { name: 'العربية' }).click()
  check('the page turns right-to-left', (await B.page.evaluate(() => document.documentElement.dir)) === 'rtl')
  check('the tabs are in Arabic', await appears(B.page.getByRole('navigation').getByRole('button', { name: 'اللوحة' })))
  await B.page.getByRole('navigation').getByRole('button', { name: 'اللوحة' }).click()
  await shot(B.page, 'e2e-08-arabic')
  await B.page.getByRole('navigation').getByRole('button', { name: 'البيت' }).click()
  await B.page.getByRole('button', { name: 'English' }).click()
  await tab(B.page, 'Board')

  console.log('Bassel reloads with no connection')
  const controlled = await B.page.evaluate(async () => {
    await navigator.serviceWorker.ready
    return Boolean(navigator.serviceWorker.controller)
  })
  if (!controlled) await B.page.reload({ waitUntil: 'networkidle' })
  await B.context.setOffline(true)
  const reloaded = await B.page
    .reload({ waitUntil: 'domcontentloaded', timeout: 20000 })
    .then(() => true)
    .catch(() => false)
  check('the app opens from the service worker', reloaded && (await appears(B.page.locator('.topbar__title strong', { hasText: 'Sample home' }))))
  check('with the last copy of the board', await appears(tile(B.page, 'Washing machine, cold wash')))
  check('and says the copy is from before', /offline/.test((await status(B.page).textContent()) ?? ''), await status(B.page).textContent())
  await shot(B.page, 'e2e-09-offline-reload')
  await B.context.setOffline(false)
  check('online again, the board is up to date', await appears(status(B.page).getByText('shared · up to date'), 40000))

  console.log('Aya deletes the home')
  await tab(A.page, 'Home')
  await A.page.getByRole('button', { name: 'Delete this home' }).click()
  await A.page.getByRole('button', { name: 'Delete for everyone' }).click()
  check('Aya is back at the start', await appears(A.page.getByRole('button', { name: 'Try a sample home' })))
  check('the board disappears from Bassel’s phone too', await appears(B.page.getByRole('button', { name: 'Try a sample home' }), 40000))
} catch (error) {
  failed++
  console.log(`  FAIL  the run stopped: ${error.message.split('\n')[0]}`)
  await shot(A.page, 'e2e-error-aya').catch(() => {})
  await shot(B.page, 'e2e-error-bassel').catch(() => {})
}

check('no errors in either browser console', problems.length === 0, problems.slice(0, 6))
await browser.close()

console.log(`\n${passed} passed, ${failed} failed`)
console.log('Measured: ' + JSON.stringify(measured))
console.log('Test users to delete:')
for (const e of Object.values(emails)) console.log('  ' + e)
process.exit(failed ? 1 : 0)
