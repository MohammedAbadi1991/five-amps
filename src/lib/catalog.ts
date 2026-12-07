// Typical appliances, to start a board quickly. Every value is a starting point that the
// user corrects from the appliance's own rating label. The source of each number is in
// docs/appliance-watts.md.
import type { SourceKind } from './types'

export interface CatalogItem {
  key: string
  icon: string
  /** Typical power while running, in watts. */
  watts: number
  always_on: boolean
  default_minutes: number | null
}

export const CATALOG: CatalogItem[] = [
  { key: 'fridge', icon: 'fridge', watts: 150, always_on: true, default_minutes: null },
  { key: 'light', icon: 'light', watts: 60, always_on: true, default_minutes: null },
  { key: 'router', icon: 'router', watts: 10, always_on: true, default_minutes: null },
  { key: 'tv', icon: 'tv', watts: 120, always_on: false, default_minutes: null },
  { key: 'laptop', icon: 'laptop', watts: 50, always_on: false, default_minutes: null },
  { key: 'washer-cold', icon: 'washer', watts: 500, always_on: false, default_minutes: 60 },
  { key: 'washer', icon: 'washer', watts: 2100, always_on: false, default_minutes: 90 },
  { key: 'water-heater', icon: 'water-heater', watts: 1500, always_on: false, default_minutes: 30 },
  { key: 'immersion', icon: 'water-heater', watts: 3000, always_on: false, default_minutes: 30 },
  { key: 'kettle', icon: 'kettle', watts: 3000, always_on: false, default_minutes: 5 },
  { key: 'microwave', icon: 'microwave', watts: 1000, always_on: false, default_minutes: 5 },
  { key: 'iron', icon: 'iron', watts: 1500, always_on: false, default_minutes: 15 },
  { key: 'hair-dryer', icon: 'hair-dryer', watts: 2000, always_on: false, default_minutes: 10 },
  { key: 'vacuum', icon: 'vacuum', watts: 900, always_on: false, default_minutes: 15 },
  { key: 'toaster', icon: 'toaster', watts: 1000, always_on: false, default_minutes: 5 },
  { key: 'ac', icon: 'ac', watts: 900, always_on: false, default_minutes: 60 },
  { key: 'heater', icon: 'heater', watts: 2000, always_on: false, default_minutes: 60 },
  { key: 'oven', icon: 'oven', watts: 2100, always_on: false, default_minutes: 45 },
  { key: 'dishwasher', icon: 'dishwasher', watts: 2200, always_on: false, default_minutes: 90 },
  { key: 'dryer', icon: 'dryer', watts: 2500, always_on: false, default_minutes: 60 },
  { key: 'pump', icon: 'pump', watts: 1100, always_on: false, default_minutes: 20 },
]

export interface Preset {
  key: string
  kind: SourceKind
  amps: number
  volts: number
}

/**
 * Limits that households live with. A limit sold in watts or volt-amperes is stored
 * as amps at the local voltage. Sources: docs/limits.md.
 */
export const PRESETS: Preset[] = [
  // Neighbourhood generator subscriptions (Lebanon, Iraq), sold by the ampere.
  { key: 'gen5', kind: 'generator', amps: 5, volts: 230 },
  { key: 'gen10', kind: 'generator', amps: 10, volts: 230 },
  // Indonesia: a 900 VA connection has a 4 A breaker, counted at 220 V.
  { key: 'id900', kind: 'grid', amps: 4, volts: 220 },
  // Italy: 3 kW contract, 3.3 kW available with no time limit.
  { key: 'it3', kind: 'grid', amps: 14.35, volts: 230 },
  // France: a 6 kVA subscription is set at 30 A (1 kVA = 5 A).
  { key: 'fr6', kind: 'grid', amps: 30, volts: 230 },
  // Japan: 30 A contract.
  { key: 'jp30', kind: 'grid', amps: 30, volts: 100 },
]

/** A home to try the board with: a 5-amp generator line and a larger state-power limit. */
export const SAMPLE_HOME: {
  sources: { label: string; kind: SourceKind; limit_amps: number; volts: number }[]
  appliances: string[]
} = {
  sources: [
    { label: 'sample.gen', kind: 'generator', limit_amps: 5, volts: 230 },
    { label: 'sample.grid', kind: 'grid', limit_amps: 15, volts: 230 },
  ],
  appliances: ['fridge', 'light', 'router', 'tv', 'washer-cold', 'water-heater', 'kettle', 'microwave', 'iron', 'ac'],
}
