const JOIN_KEY = 'fiveamps.join'

/** A home code that arrived in the link (?join=CODE) waits here until the visitor has signed in. */
export function rememberJoinCode() {
  const code = new URLSearchParams(location.search).get('join')
  if (!code) return
  try {
    sessionStorage.setItem(JOIN_KEY, code)
  } catch {
    // ignore
  }
  history.replaceState(null, '', location.pathname)
}
export function pendingJoinCode(): string {
  try {
    return sessionStorage.getItem(JOIN_KEY) ?? ''
  } catch {
    return ''
  }
}
export function forgetJoinCode() {
  try {
    sessionStorage.removeItem(JOIN_KEY)
  } catch {
    // ignore
  }
}
