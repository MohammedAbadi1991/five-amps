import { describe, expect, it } from 'vitest'
import { ampsOf, checkTurnOn, formatAmps, formatWatts, hoursBySource, isRunning, level, limitWatts, loadWatts, ltr, minutesLeft, suggestOff } from './budget'
import type { Appliance, HomeEvent, Source } from './types'

const NOW = Date.parse('2026-12-07T10:00:00Z')
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString()

function appliance(name: string, watts: number, extra: Partial<Appliance> = {}): Appliance {
  return {
    id: name,
    name,
    icon: 'plug',
    watts,
    always_on: false,
    default_minutes: null,
    is_on: false,
    on_by: null,
    on_by_name: null,
    on_at: null,
    on_until: null,
    position: 0,
    ...extra,
  }
}

const generator: Source = { id: 'gen', label: 'Generator', kind: 'generator', limit_amps: 5, volts: 230, position: 0 }
const fridge = appliance('fridge', 150, { always_on: true })
const washer = appliance('washer', 500)
const microwave = appliance('microwave', 1000)
const tv = appliance('tv', 120)
const on = (a: Appliance, until: string | null = null): Appliance => ({ ...a, is_on: true, on_at: at(-5), on_until: until })

describe('limitWatts and ampsOf', () => {
  it('a 5 A line at 230 V carries 1150 W', () => {
    expect(limitWatts(generator)).toBe(1150)
  })
  it('a contract in watts stored as amps comes back as the same watts', () => {
    expect(limitWatts({ ...generator, limit_amps: 14.35 })).toBe(3301)
  })
  it('no source means no limit', () => {
    expect(limitWatts(null)).toBeNull()
  })
  it('1150 W at 230 V is 5 A', () => {
    expect(ampsOf(1150, 230)).toBe(5)
  })
})

describe('isRunning', () => {
  it('counts an always-on appliance even when it is not switched on', () => {
    expect(isRunning(fridge, NOW)).toBe(true)
  })
  it('counts an appliance that is on with no timer', () => {
    expect(isRunning(on(washer), NOW)).toBe(true)
  })
  it('counts an appliance whose timer is still running', () => {
    expect(isRunning(on(washer, at(1)), NOW)).toBe(true)
  })
  it('stops counting when the timer has run out, although is_on is still true', () => {
    expect(isRunning(on(washer, at(-1)), NOW)).toBe(false)
  })
  it('does not count at the exact moment the timer ends', () => {
    expect(isRunning(on(washer, at(0)), NOW)).toBe(false)
  })
})

describe('loadWatts', () => {
  it('adds always-on and running appliances and leaves the others out', () => {
    expect(loadWatts([fridge, on(washer), microwave, on(tv, at(-2))], NOW)).toBe(650)
  })
  it('can leave one appliance out', () => {
    expect(loadWatts([fridge, on(washer)], NOW, 'washer')).toBe(150)
  })
})

describe('level', () => {
  it('is ok below 85% of the limit', () => {
    expect(level(900, 1150)).toBe('ok')
  })
  it('is tight from 85% of the limit', () => {
    expect(level(978, 1150)).toBe('tight')
  })
  it('is still only tight at exactly the limit', () => {
    expect(level(1150, 1150)).toBe('tight')
  })
  it('is over above the limit', () => {
    expect(level(1151, 1150)).toBe('over')
  })
  it('is none without a limit', () => {
    expect(level(5000, null)).toBe('none')
  })
})

describe('checkTurnOn', () => {
  it('lets the washer on next to the fridge', () => {
    expect(checkTurnOn([fridge, washer, microwave], generator, washer, NOW)).toEqual({ fits: true, loadW: 150, afterW: 650, limitW: 1150, overByW: 0 })
  })
  it('refuses the microwave once the washer runs, and says by how much', () => {
    expect(checkTurnOn([fridge, on(washer), microwave], generator, microwave, NOW)).toEqual({ fits: false, loadW: 650, afterW: 1650, limitW: 1150, overByW: 500 })
  })
  it('fits when the total is exactly the limit', () => {
    const exact = appliance('exact', 1000)
    expect(checkTurnOn([fridge, exact], generator, exact, NOW).fits).toBe(true)
  })
  it('does not count the appliance twice when it is already on', () => {
    expect(checkTurnOn([fridge, on(washer)], generator, washer, NOW).afterW).toBe(650)
  })
  it('lets the microwave on after the washer’s timer ran out', () => {
    expect(checkTurnOn([fridge, on(washer, at(-1)), microwave], generator, microwave, NOW).fits).toBe(true)
  })
  it('always fits when the home has no active source', () => {
    expect(checkTurnOn([fridge, microwave], null, microwave, NOW)).toMatchObject({ fits: true, limitW: null })
  })
})

describe('suggestOff', () => {
  const grid: Source = { ...generator, id: 'grid', limit_amps: 15 } // 3450 W
  const heater = appliance('heater', 3000)
  const kettle = appliance('kettle', 3000)

  it('suggests nothing when the appliance fits', () => {
    expect(suggestOff([fridge, washer], generator, washer, NOW)).toEqual([])
  })
  it('suggests the one running appliance that frees enough', () => {
    expect(suggestOff([fridge, on(heater), kettle], grid, kettle, NOW).map((a) => a.id)).toEqual(['heater'])
  })
  it('prefers the smallest single appliance that is enough', () => {
    const big = on(appliance('big', 2000))
    const small = on(appliance('small', 400))
    const target = appliance('target', 1200) // 150 + 2000 + 400 + 1200 = 3750, over by 300
    expect(suggestOff([fridge, big, small, target], grid, target, NOW).map((a) => a.id)).toEqual(['small'])
  })
  it('combines the largest ones when no single appliance is enough', () => {
    const a = on(appliance('a', 1000))
    const b = on(appliance('b', 900))
    const c = on(appliance('c', 300))
    const target = appliance('target', 3000) // 150 + 2200 + 3000 = 5350, over by 1900
    expect(suggestOff([fridge, a, b, c, target], grid, target, NOW).map((x) => x.id)).toEqual(['a', 'b'])
  })
  it('never suggests an always-on appliance', () => {
    // The fridge alone would free enough, but only the TV may be suggested.
    expect(suggestOff([fridge, on(tv), microwave], generator, microwave, NOW).map((a) => a.id)).toEqual(['tv'])
    expect(suggestOff([fridge, microwave, appliance('oven', 1100)], generator, appliance('oven', 1100), NOW)).toEqual([])
  })
  it('suggests nothing when even switching everything off would not be enough', () => {
    expect(suggestOff([fridge, on(washer), heater], generator, heater, NOW)).toEqual([])
  })
})

describe('minutesLeft', () => {
  it('rounds up to whole minutes', () => {
    expect(minutesLeft(on(washer, new Date(NOW + 61_000).toISOString()), NOW)).toBe(2)
  })
  it('is null without a timer, when off, and after the end', () => {
    expect(minutesLeft(on(washer), NOW)).toBeNull()
    expect(minutesLeft(washer, NOW)).toBeNull()
    expect(minutesLeft(on(washer, at(-1)), NOW)).toBeNull()
  })
})

describe('formatting', () => {
  it('shows amps with one decimal', () => {
    expect(formatAmps(4.3478)).toBe('4.3')
    expect(formatAmps(120)).toBe('120')
    expect(formatAmps(0.0435)).toBe('0.04')
    expect(formatAmps(0)).toBe('0.0')
  })
  it('shows watts below 1000 and kilowatts from 1000', () => {
    expect(formatWatts(900)).toBe('900 W')
    expect(formatWatts(3000)).toBe('3 kW')
    expect(formatWatts(2100)).toBe('2.1 kW')
    expect(formatWatts(1150)).toBe('1.15 kW')
    expect(formatWatts(3450)).toBe('3.45 kW')
    expect(formatWatts(999)).toBe('999 W')
  })
})

describe('hoursBySource', () => {
  const event = (iso: string, label: string): HomeEvent => ({ id: iso, kind: 'source', appliance_id: null, label, by_name: null, load_w: 0, limit_w: 0, at: iso })
  const local = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime()

  it('counts the hours between source changes, up to now', () => {
    const events = [event(new Date(local(7, 8)).toISOString(), 'Generator'), event(new Date(local(7, 11)).toISOString(), 'State power')]
    expect(hoursBySource(events, local(7, 0), local(7, 13))).toEqual([{ day: '2026-12-07', hours: { Generator: 3, 'State power': 2 } }])
  })
  it('splits a period that crosses midnight between the two days', () => {
    const events = [event(new Date(local(6, 22)).toISOString(), 'Generator')]
    expect(hoursBySource(events, local(6, 0), local(7, 3))).toEqual([
      { day: '2026-12-06', hours: { Generator: 2 } },
      { day: '2026-12-07', hours: { Generator: 3 } },
    ])
  })
  it('ignores other kinds of events and time before the window', () => {
    const events: HomeEvent[] = [
      event(new Date(local(5, 12)).toISOString(), 'Generator'),
      { id: 'x', kind: 'on', appliance_id: 'a', label: 'Kettle', by_name: 'A', load_w: 1, limit_w: 2, at: new Date(local(7, 1)).toISOString() },
    ]
    expect(hoursBySource(events, local(7, 0), local(7, 2))).toEqual([{ day: '2026-12-07', hours: { Generator: 2 } }])
  })
  it('returns nothing when no source change was recorded', () => {
    expect(hoursBySource([], local(7, 0), local(7, 2))).toEqual([])
  })
})

describe('ltr', () => {
  it('wraps a value in isolate marks and leaves the text itself alone', () => {
    expect(ltr('2.2 A')).toBe('\u20662.2 A\u2069')
    expect(ltr(5).replace(/[\u2066\u2069]/g, '')).toBe('5')
  })
})
