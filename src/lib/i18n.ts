// Languages. English is complete and is the fallback for a key another language lacks.
import { useSyncExternalStore } from 'react'
import { ar } from '../locales/ar'
import { en } from '../locales/en'
import { setTranslator } from './store'

export type Lang = 'en' | 'ar'

export const LANGUAGES: { code: Lang; label: string; dir: 'ltr' | 'rtl' }[] = [
  { code: 'en', label: 'English', dir: 'ltr' },
  { code: 'ar', label: 'العربية', dir: 'rtl' },
]

const TABLES: Record<Lang, Record<string, string>> = { en, ar }
const LANG_KEY = 'fiveamps.lang'

function initial(): Lang {
  try {
    const stored = localStorage.getItem(LANG_KEY)
    if (stored === 'en' || stored === 'ar') return stored
  } catch {
    // ignore
  }
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('ar') ? 'ar' : 'en'
}

let lang: Lang = initial()
const listeners = new Set<() => void>()

function apply() {
  if (typeof document === 'undefined') return
  document.documentElement.lang = lang
  document.documentElement.dir = LANGUAGES.find((l) => l.code === lang)?.dir ?? 'ltr'
}
apply()

export function translate(key: string, vars?: Record<string, string | number>): string {
  let text = TABLES[lang][key] ?? en[key] ?? key
  if (vars) {
    for (const [name, value] of Object.entries(vars)) text = text.split(`{${name}}`).join(String(value))
  }
  return text
}
setTranslator(translate)

export function setLanguage(next: Lang) {
  lang = next
  try {
    localStorage.setItem(LANG_KEY, next)
  } catch {
    // ignore
  }
  apply()
  for (const l of listeners) l()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useLanguage(): Lang {
  return useSyncExternalStore(subscribe, () => lang)
}

/** The translate function, re-rendering the caller when the language changes. */
export function useT(): typeof translate {
  useLanguage()
  return translate
}

function locale(): string {
  return lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB'
}

/** "14:05" for today, "Mon 14:05" for another day. */
export function formatTime(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const time = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', hour12: false })
  const now = new Date()
  const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
  if (sameDay) return time
  return `${d.toLocaleDateString(locale(), { weekday: 'short' })} ${time}`
}

/** "Mon 7 Dec" from a local YYYY-MM-DD key. */
export function formatDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })
}
