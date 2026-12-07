export type SourceKind = 'generator' | 'grid' | 'solar' | 'other'

/** What feeds the home right now, with its limit. */
export interface Source {
  id: string
  label: string
  kind: SourceKind
  limit_amps: number
  volts: number
  position: number
}

export interface Appliance {
  id: string
  name: string
  icon: string
  watts: number
  always_on: boolean
  default_minutes: number | null
  is_on: boolean
  on_by: string | null
  on_by_name: string | null
  on_at: string | null
  on_until: string | null
  position: number
}

export interface Home {
  id: string
  name: string
  join_code: string | null
  active_source_id: string | null
  source_changed_at: string
  source_changed_by: string | null
}

export interface Member {
  user_id: string
  name: string
}

export interface Board {
  home: Home
  sources: Source[]
  appliances: Appliance[]
  members: Member[]
}

export type EventKind = 'on' | 'off' | 'refused' | 'forced' | 'source'

export interface HomeEvent {
  id: number | string
  kind: EventKind
  appliance_id: string | null
  label: string | null
  by_name: string | null
  load_w: number | null
  limit_w: number | null
  at: string
}

/** The answer to "may this appliance go on now?" */
export interface TurnOnResult {
  ok: boolean
  forced?: boolean
  load_w: number
  watts: number
  limit_w: number | null
}
