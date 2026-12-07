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
    client = createClient<any>(url, key, { db: { timeout: 8000 } })
  }
  return client
}

/** True when a call failed because the backend could not be reached, not because it refused. */
export function isNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  if (!error || typeof error !== 'object') return false
  const e = error as { status?: number; code?: string; message?: string; name?: string }
  if (e.status === 0) return true
  if (e.name === 'AbortError' || e.name === 'TimeoutError' || e.name === 'AuthRetryableFetchError') return true
  const text = `${e.code ?? ''} ${e.message ?? ''}`
  return /failed to fetch|networkerror|network request failed|load failed|timed out|timeout|aborted|fetch failed/i.test(text)
}
