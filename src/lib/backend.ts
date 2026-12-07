import { createClient } from '@aws-amplifygen3/backend-client-js'

// Both values are set by Amplify for every deployment and inlined at build time
// (vite.config.ts). The publishable key is meant for browsers: it grants only the
// signed-out role, and row level security decides what a signed-in user sees.
const url: string = import.meta.env.AMPLIFY_BACKEND_URL
const key: string = import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY

/** False in a build that has no backend, where the app still works on one device. */
export const backendConfigured = Boolean(url && key)

type Client = ReturnType<typeof createClient<any>>
let client: Client | undefined

export function backend(): Client {
  if (!client) {
    // The board polls, so a call that hangs on a dead connection must fail quickly.
    client = createClient<any>(url, key, { db: { timeout: 8000 }, global: { fetch: fetchFromBackend } })
  }
  return client
}

/**
 * 502, 503 and 504 are answers from the gateway in front of the backend, not from the backend:
 * it did not answer in time (it sleeps after 5 quiet minutes and has to wake up), or it could
 * not be reached. The backend refused nothing. Whether a change was made is not known, which is
 * why the only changes the app sends again are ones that are safe to make twice.
 */
const NOT_REACHED = new Set([502, 503, 504])

/** Gives such an answer one known body, so that isNetworkError recognises it whichever part of the client made the call. */
async function fetchFromBackend(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const response = await globalThis.fetch(input, init)
  if (!NOT_REACHED.has(response.status)) return response
  return new Response(JSON.stringify({ code: 'BACKEND_NOT_REACHED', message: `The backend did not answer in time (HTTP ${response.status}).` }), {
    status: response.status,
    headers: { 'content-type': 'application/json' },
  })
}

/** True when a call failed because the backend could not be reached, not because it refused. */
export function isNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  if (!error || typeof error !== 'object') return false
  const e = error as { status?: number; code?: string; message?: string; name?: string }
  if (e.status === 0 || (typeof e.status === 'number' && NOT_REACHED.has(e.status))) return true
  if (e.name === 'AbortError' || e.name === 'TimeoutError' || e.name === 'AuthRetryableFetchError') return true
  const text = `${e.code ?? ''} ${e.message ?? ''}`
  return /failed to fetch|networkerror|network request failed|load failed|timed out|timeout|aborted|fetch failed|BACKEND_NOT_REACHED|did not answer in time/i.test(text)
}
