// Times the first request to a backend that has been left alone, and the two requests after it.
// On the Basic plan a backend goes idle after 5 quiet minutes and wakes on the next request.
// This shows what that first request costs a person who opens the app after a pause.
//
//   node --env-file=<file with AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY> \
//     scripts/measure-wake.mjs [quiet minutes before each round] [rounds] [kind of request]
//
// Kinds of request (each round sends the same one three times):
//   session  "is anybody signed in here?", asked by a client that has nothing stored (the default)
//   signin   a sign-in for an address that does not exist, so the database has to be asked
//   read     a Data API read with the publishable key, signed out
//   health   the backend's /health route
//   signup   a sign-up with a new @example.com address: the only kind that writes. It prints the
//            addresses, so delete them: aws amplifygen3 backend user delete --env <env> --email <email> --yes
//
// The other kinds write nothing to the backend. The publishable key and request IDs are not printed.
// Request 1 of a run also opens the connection that requests 2 and 3 reuse. To see how much of a
// slow first answer that is, run the script twice in a row with no quiet time and read request 1
// of the second run: a new connection to a backend that is awake.
import { randomBytes } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { createClient } from '@aws-amplifygen3/backend-client-js'

const url = process.env.AMPLIFY_BACKEND_URL
const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY
const kinds = ['session', 'signin', 'read', 'health', 'signup']
const quietMinutes = Number(process.argv[2] ?? 0)
const rounds = Number(process.argv[3] ?? 1)
const kind = process.argv[4] ?? 'session'
if (!url || !key || !kinds.includes(kind) || !Number.isFinite(quietMinutes) || !Number.isInteger(rounds)) {
  console.error('usage: node --env-file=<env file> scripts/measure-wake.mjs [quiet minutes] [rounds] [session|signin|read|health|signup]')
  process.exit(2)
}
const stamp = () => new Date().toISOString().slice(11, 19) + 'Z'
const short = (text) => String(text ?? '').replace(/Request ID: \S+/g, 'Request ID: (not printed)').slice(0, 200)
const describe = (error) => ({ status: error.status ?? null, code: error.code ?? null, message: short(error.message) })

const send = {
  async session() {
    const { data, error } = await createClient(url, key).auth.getSession()
    return error ? describe(error) : { status: 200, signed_in: Boolean(data?.session) }
  },
  async signin() {
    const email = `fiveamps-nobody-${randomBytes(4).toString('hex')}@example.com`
    const { error } = await createClient(url, key).auth.signIn.email({ email, password: randomBytes(18).toString('base64url') })
    // "Invalid email or password" (401) is the healthy answer: the database was asked and said no.
    return error ? describe(error) : { status: 200 }
  },
  async read() {
    const response = await fetch(new URL('/rest/homes?select=id&limit=1', url), { headers: { apikey: key } })
    const body = await response.text()
    return { status: response.status, body: short(body) }
  },
  async signup() {
    const email = `fiveamps-wake-${randomBytes(4).toString('hex')}@example.com`
    const { data, error } = await createClient(url, key).auth.signUp.email({ email, password: randomBytes(18).toString('base64url'), name: 'Wake' })
    return { email, ...(error ? describe(error) : { status: 200, signed_in: Boolean(data?.session) }) }
  },
  async health() {
    const response = await fetch(new URL('/health', url))
    return { status: response.status }
  },
}

for (let round = 1; round <= rounds; round++) {
  if (quietMinutes > 0) {
    console.log(`${stamp()} round ${round}: leaving the backend alone for ${quietMinutes} min`)
    await sleep(quietMinutes * 60_000)
  }
  for (let i = 1; i <= 3; i++) {
    const started = performance.now()
    let outcome
    try {
      outcome = await send[kind]()
    } catch (e) {
      outcome = { thrown: String(e?.name ?? 'Error'), message: short(e?.message ?? e) }
    }
    console.log(`${stamp()} round ${round} request ${i} (${kind}): ${Math.round(performance.now() - started)} ms ${JSON.stringify(outcome)}`)
  }
}
