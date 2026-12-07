// The arithmetic of the board. No network, no storage: the same functions run for a
// guest on one phone and, as a preview of the server's answer, for a shared home.
// The database repeats this check in turn_on(), which has the final word.
import type { Appliance, HomeEvent, Source } from './types'

/** Share of the limit from which the board shows the home as "tight". */
export const TIGHT_SHARE = 0.85

export function limitWatts(source: Source | null | undefined): number | null {
  if (!source) return null
  return Math.round(source.limit_amps * source.volts)
}

/** Current drawn by a load, assuming a power factor of 1 (see README, "What the numbers mean"). */
export function ampsOf(watts: number, volts: number): number {
  return watts / volts
}

/** An appliance counts when it is always on, or switched on with a timer that has not run out. */
export function isRunning(a: Appliance, nowMs: number): boolean {
  if (a.always_on) return true
  if (!a.is_on) return false
  return a.on_until === null || Date.parse(a.on_until) > nowMs
}

export function loadWatts(appliances: Appliance[], nowMs: number, exceptId?: string): number {
  let total = 0
  for (const a of appliances) {
    if (a.id !== exceptId && isRunning(a, nowMs)) total += a.watts
  }
  return total
}

export type Level = 'ok' | 'tight' | 'over' | 'none'

export function level(loadW: number, limitW: number | null): Level {
  if (limitW === null) return 'none'
  if (loadW > limitW) return 'over'
  if (loadW >= limitW * TIGHT_SHARE) return 'tight'
  return 'ok'
}

export interface Check {
  fits: boolean
  /** Load without the appliance. */
  loadW: number
  /** Load with it switched on. */
  afterW: number
  limitW: number | null
  /** How far over the limit it would be; 0 when it fits. */
  overByW: number
}

export function checkTurnOn(appliances: Appliance[], source: Source | null | undefined, target: Appliance, nowMs: number): Check {
  const limitW = limitWatts(source)
  const loadW = loadWatts(appliances, nowMs, target.id)
  const afterW = loadW + target.watts
  const fits = limitW === null || afterW <= limitW
  return { fits, loadW, afterW, limitW, overByW: fits || limitW === null ? 0 : afterW - limitW }
}

/**
 * What to switch off so that `target` fits: the single smallest running appliance
 * that frees enough, else the largest ones until there is room. Always-on loads are
 * never suggested. Empty when nothing that can be switched off would be enough.
 */
export function suggestOff(appliances: Appliance[], source: Source | null | undefined, target: Appliance, nowMs: number): Appliance[] {
  const check = checkTurnOn(appliances, source, target, nowMs)
  if (check.fits) return []
  const candidates = appliances
    .filter((a) => a.id !== target.id && !a.always_on && isRunning(a, nowMs))
    .sort((a, b) => a.watts - b.watts)
  const single = candidates.find((a) => a.watts >= check.overByW)
  if (single) return [single]
  const picked: Appliance[] = []
  let freed = 0
  for (const a of [...candidates].reverse()) {
    picked.push(a)
    freed += a.watts
    if (freed >= check.overByW) return picked
  }
  return []
}

/** Minutes left on an appliance's timer, or null when it has none or is off. */
export function minutesLeft(a: Appliance, nowMs: number): number | null {
  if (!a.is_on || a.on_until === null) return null
  const ms = Date.parse(a.on_until) - nowMs
  return ms > 0 ? Math.ceil(ms / 60000) : null
}

export function formatAmps(amps: number): string {
  if (amps >= 100) return amps.toFixed(0)
  // A router draws 0.04 A: "0.0" would read as nothing.
  if (amps > 0 && amps < 0.1) return amps.toFixed(2)
  return amps.toFixed(1)
}

/**
 * Keeps a number with its Latin unit ("2.2 A", "500 W") in that order inside
 * right-to-left text, by wrapping it in Unicode isolate marks.
 */
export function ltr(text: string | number): string {
  return '\u2066' + text + '\u2069'
}

export function formatWatts(watts: number): string {
  // 1150 W is "1.15 kW", 1500 W "1.5 kW", 3000 W "3 kW".
  if (watts >= 1000) return Math.round(watts / 10) / 100 + ' kW'
  return watts + ' W'
}

export interface DaySummary {
  /** Local date, YYYY-MM-DD. */
  day: string
  /** Hours each source label was active that day. */
  hours: Record<string, number>
}

/**
 * Hours per power source per local day, from the 'source' events (each one says
 * "from this moment the home is on <label>"). Time before the first event is not counted.
 */
export function hoursBySource(events: HomeEvent[], fromMs: number, toMs: number): DaySummary[] {
  const switches = events
    .filter((e) => e.kind === 'source' && e.label)
    .map((e) => ({ at: Date.parse(e.at), label: e.label as string }))
    .sort((a, b) => a.at - b.at)
  const byDay = new Map<string, Record<string, number>>()
  const add = (startMs: number, endMs: number, label: string) => {
    let cursor = startMs
    while (cursor < endMs) {
      const d = new Date(cursor)
      const nextMidnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime()
      const sliceEnd = Math.min(endMs, nextMidnight)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const row = byDay.get(key) ?? {}
      row[label] = (row[label] ?? 0) + (sliceEnd - cursor) / 3_600_000
      byDay.set(key, row)
      cursor = sliceEnd
    }
  }
  for (let i = 0; i < switches.length; i++) {
    const start = Math.max(switches[i].at, fromMs)
    const end = Math.min(i + 1 < switches.length ? switches[i + 1].at : toMs, toMs)
    if (end > start) add(start, end, switches[i].label)
  }
  return [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, hours]) => ({ day, hours }))
}
