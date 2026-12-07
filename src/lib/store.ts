// The app's state and everything that changes it.
//
// Two modes:
//   guest  - one device, no account. The board lives in localStorage.
//   cloud  - a signed-in member of a shared home. The board lives in Postgres and
//            every change goes through the Data API; a copy is kept on the device
//            so the board still opens, and taps are kept and sent later, when the
//            connection is gone.
import { useSyncExternalStore } from 'react'
import { backend, backendConfigured, isNetworkError } from './backend'
import { checkTurnOn, isRunning, limitWatts, loadWatts } from './budget'
import type { Appliance, Board, Home, HomeEvent, Member, Source, SourceKind, TurnOnResult } from './types'

export interface User {
  id: string
  name: string
  email: string | null
}

export interface HomeRef {
  id: string
  name: string
}

/** A tap made while offline, waiting to be sent. */
export interface Pending {
  id: string
  type: 'on' | 'off' | 'source'
  homeId: string
  targetId: string
  minutes: number | null
  at: number
}

export interface Notice {
  kind: 'info' | 'error' | 'success'
  text: string
  id: number
}

export interface SourceInput {
  label: string
  kind: SourceKind
  limit_amps: number
  volts: number
}

export interface ApplianceInput {
  name: string
  icon: string
  watts: number
  always_on: boolean
  default_minutes: number | null
}

export interface State {
  /** The first check of the stored session and board is done. */
  ready: boolean
  configured: boolean
  user: User | null
  homes: HomeRef[]
  /** The shared home on screen, or null for the device's own board. */
  homeId: string | null
  board: Board | null
  /** Server clock minus device clock, in ms. Timers are server times. */
  offsetMs: number
  online: boolean
  /** Device time of the last answer from the backend for this board. */
  syncedAt: number | null
  pending: Pending[]
  /** The board stopped asking the backend because nobody touched it for a while. */
  paused: boolean
  notice: Notice | null
}

const GUEST_KEY = 'fiveamps.guest.v1'
const GUEST_EVENTS_KEY = 'fiveamps.guest.events.v1'
const HOME_KEY = 'fiveamps.home'
const PENDING_KEY = 'fiveamps.pending.v1'
const boardKey = (homeId: string) => `fiveamps.board.${homeId}`

// How often an open board asks the backend for changes. The database is billed while it is
// awake and falls asleep after five quiet minutes, so a board that nobody is looking at
// must stop asking: quick while someone is using it, slower after, silent in the end.
const POLL_FAST_MS = 4000
const POLL_SLOW_MS = 20000
const FAST_FOR_MS = 90_000
const STOP_AFTER_MS = 10 * 60_000

// A backend that was asleep may not answer its first request in time. The app asks again
// after this long, and a little longer each time, instead of showing an error.
const WAKE_RETRY_MS = 2000
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

let state: State = {
  ready: false,
  configured: backendConfigured,
  user: null,
  homes: [],
  homeId: null,
  board: null,
  offsetMs: 0,
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  syncedAt: null,
  pending: [],
  paused: false,
  notice: null,
}

const listeners = new Set<() => void>()
function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  for (const l of listeners) l()
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export function useStore(): State {
  return useSyncExternalStore(subscribe, () => state)
}
export function getState(): State {
  return state
}

let noticeId = 0
export function notify(kind: Notice['kind'], text: string) {
  const id = ++noticeId
  set({ notice: { kind, text, id } })
  setTimeout(
    () => {
      if (state.notice?.id === id) set({ notice: null })
    },
    kind === 'error' ? 7000 : 3500,
  )
}
export function clearNotice() {
  set({ notice: null })
}

// ---------------------------------------------------------------------------
// Device storage
// ---------------------------------------------------------------------------

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage full or blocked: the app still works for this visit.
  }
}
function remove(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    // ignore
  }
}

function uuid(): string {
  return crypto.randomUUID()
}

/** Now, on the server's clock. */
export function serverNow(): number {
  return Date.now() + state.offsetMs
}

function saveBoard(board: Board) {
  if (state.homeId) write(boardKey(state.homeId), { board, syncedAt: state.syncedAt })
  else write(GUEST_KEY, board)
}

function setBoard(board: Board | null) {
  set({ board })
  if (board) saveBoard(board)
}

// ---------------------------------------------------------------------------
// Start-up
// ---------------------------------------------------------------------------

let started = false
export async function init() {
  if (started) return
  started = true
  window.addEventListener('online', () => {
    set({ online: true })
    void flushPending().then(() => refresh())
  })
  window.addEventListener('offline', () => set({ online: false }))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') touch()
  })
  document.addEventListener('pointerdown', touch, { passive: true })
  document.addEventListener('keydown', touch)
  setInterval(poll, 1000)
  // Timers run out without any network call: redraw twice a minute.
  setInterval(() => {
    if (state.board) set({ board: { ...state.board } })
  }, 30000)

  set({ pending: read<Pending[]>(PENDING_KEY) ?? [] })

  if (!backendConfigured) {
    set({ ready: true, board: read<Board>(GUEST_KEY) })
    return
  }

  // Show what the device already has before the network answers.
  const storedHome = read<string>(HOME_KEY)
  if (storedHome) {
    const cached = read<{ board: Board; syncedAt: number | null }>(boardKey(storedHome))
    if (cached) set({ homeId: storedHome, board: cached.board, syncedAt: cached.syncedAt })
  }
  if (!state.board) set({ board: read<Board>(GUEST_KEY) })

  await startSession()
}

/** Counts sign-ins and sign-outs, so a late answer to an older question cannot undo one. */
let sessionChanges = 0
let sessionTries = 0

/** Asks who is signed in. If the backend cannot be reached, shows the device's copy and asks again. */
async function startSession() {
  const asked = sessionChanges
  const { data, error } = await backend().auth.getSession()
  if (asked !== sessionChanges) return
  const session = data?.session
  if (error && isNetworkError(error)) {
    // Offline, or the backend is still waking up: keep the copy on screen and ask again,
    // a little later each time.
    if (!state.ready) set({ ready: true, user: read<User>('fiveamps.user') })
    set({ online: false })
    sessionTries++
    setTimeout(() => void startSession(), Math.min(sessionTries * WAKE_RETRY_MS, 30_000))
    return
  }
  if (!session?.user) {
    remove('fiveamps.user')
    set({ ready: true, user: null, homeId: null, homes: [], board: read<Board>(GUEST_KEY), syncedAt: null, online: true })
    return
  }
  const user: User = { id: session.user.id, name: session.user.name ?? '', email: session.user.email ?? null }
  write('fiveamps.user', user)
  set({ user, online: true })
  await loadHomes()
  set({ ready: true })
  await flushPending()
}

let homesRetry: ReturnType<typeof setTimeout> | undefined
let homesTries = 0
async function loadHomes(preferId?: string) {
  if (!state.user) return
  // Only this person's own memberships: a member may read every member row of a home they are in,
  // so without the filter a home would be listed once per person in it.
  const { data, error } = await backend()
    .from('home_members')
    .select('home_id, homes(id, name)')
    .eq('user_id', state.user.id)
    .order('joined_at')
  clearTimeout(homesRetry)
  if (error) {
    if (isNetworkError(error)) {
      // Not reached (offline, or the backend is waking up): ask again, so the list of homes
      // arrives once it answers. The wanted home is kept unless the person chose another meanwhile.
      set({ online: false })
      const shown = state.homeId
      homesTries++
      homesRetry = setTimeout(() => void loadHomes(state.homeId === shown ? preferId : undefined), Math.min(homesTries * WAKE_RETRY_MS, 30_000))
    }
    return
  }
  homesTries = 0
  const homes: HomeRef[] = []
  for (const row of (data ?? []) as { home_id: string; homes: HomeRef | HomeRef[] | null }[]) {
    const h = Array.isArray(row.homes) ? row.homes[0] : row.homes
    if (h && !homes.some((x) => x.id === h.id)) homes.push({ id: h.id, name: h.name })
  }
  const wanted = preferId ?? state.homeId ?? read<string>(HOME_KEY)
  const homeId = homes.find((h) => h.id === wanted)?.id ?? homes[0]?.id ?? null
  if (homeId) {
    write(HOME_KEY, homeId)
    const cached = homeId === state.homeId ? null : read<{ board: Board; syncedAt: number | null }>(boardKey(homeId))
    set({ homes, homeId, ...(cached ? { board: cached.board, syncedAt: cached.syncedAt } : {}) })
    await refresh()
  } else {
    remove(HOME_KEY)
    set({ homes, homeId: null, board: read<Board>(GUEST_KEY), syncedAt: null })
  }
}

// ---------------------------------------------------------------------------
// Reading the shared board
// ---------------------------------------------------------------------------

let lastActive = Date.now()
let lastAsked = 0

/** Someone is using the board: ask the backend quickly again. */
export function touch() {
  lastActive = Date.now()
  if (state.paused) {
    set({ paused: false })
    void refresh()
  }
}

function poll() {
  if (document.visibilityState !== 'visible' || !state.homeId || !state.user || state.paused) return
  const now = Date.now()
  const quiet = now - lastActive
  if (quiet > STOP_AFTER_MS) {
    set({ paused: true })
    return
  }
  if (now - lastAsked >= (quiet < FAST_FOR_MS ? POLL_FAST_MS : POLL_SLOW_MS)) void refresh()
}

/** What other people can change on a board, to tell a real change from an identical answer. */
function fingerprint(board: Board): string {
  return JSON.stringify([board.home, board.sources, board.appliances, board.members])
}

let refreshing = false
export async function refresh() {
  if (!state.user || !state.homeId || refreshing) return
  refreshing = true
  lastAsked = Date.now()
  const homeId = state.homeId
  try {
    const sent = Date.now()
    const { data, error } = await backend().rpc('get_board', { p_home: homeId })
    if (state.homeId !== homeId) return
    if (error) {
      if (isNetworkError(error)) set({ online: false })
      return
    }
    const got = Date.now()
    const payload = data as { now: string; home: Home | null; sources: Source[]; appliances: Appliance[]; members: Member[] }
    if (!payload.home) {
      // Not a member any more (removed, or the home was deleted).
      remove(boardKey(homeId))
      await loadHomes()
      return
    }
    const board = applyPending({
      home: payload.home,
      sources: payload.sources.map(normalizeSource),
      appliances: payload.appliances,
      members: payload.members,
    })
    // The answer was made about halfway between sending and receiving.
    const offsetMs = Date.parse(payload.now) - (sent + got) / 2
    // A change made by someone else means the home is busy: keep asking quickly for a while.
    if (state.board && state.board.home.id === homeId && fingerprint(state.board) !== fingerprint(board)) lastActive = got
    set({ board, offsetMs, syncedAt: got, online: true })
    write(boardKey(homeId), { board, syncedAt: got })
    if (state.pending.length > 0) void flushPending()
  } finally {
    refreshing = false
  }
}

function normalizeSource(s: Source): Source {
  return { ...s, limit_amps: Number(s.limit_amps), volts: Number(s.volts) }
}

/** Shows taps that are still waiting to be sent on top of what the server said. */
function applyPending(board: Board): Board {
  const mine = state.pending.filter((p) => p.homeId === board.home.id)
  if (mine.length === 0) return board
  let next = board
  for (const p of mine) next = applyLocally(next, p, state.user?.name ?? '')
  return next
}

function applyLocally(board: Board, p: Pick<Pending, 'type' | 'targetId' | 'minutes' | 'at'>, byName: string): Board {
  if (p.type === 'source') {
    return {
      ...board,
      home: { ...board.home, active_source_id: p.targetId, source_changed_at: new Date(p.at + state.offsetMs).toISOString(), source_changed_by: byName },
    }
  }
  return {
    ...board,
    appliances: board.appliances.map((a) => {
      if (a.id !== p.targetId) return a
      if (p.type === 'off') return { ...a, is_on: false, on_by: null, on_by_name: null, on_at: null, on_until: null }
      const start = p.at + state.offsetMs
      return {
        ...a,
        is_on: true,
        on_by: state.user?.id ?? 'guest',
        on_by_name: byName,
        on_at: new Date(start).toISOString(),
        on_until: p.minutes ? new Date(start + p.minutes * 60000).toISOString() : null,
      }
    }),
  }
}

// ---------------------------------------------------------------------------
// Taps on the board
// ---------------------------------------------------------------------------

function isCloud(): boolean {
  return Boolean(state.user && state.homeId)
}

function queue(p: Omit<Pending, 'id' | 'at' | 'homeId'>) {
  if (!state.board || !state.homeId) return
  const entry: Pending = { ...p, id: uuid(), at: Date.now(), homeId: state.homeId }
  // A newer tap on the same thing replaces an older one that was never sent.
  const pending = [...state.pending.filter((x) => !(x.homeId === entry.homeId && x.targetId === entry.targetId && x.type !== 'source') || p.type === 'source'), entry]
  write(PENDING_KEY, pending)
  set({ pending, online: false })
  setBoard(applyLocally(state.board, entry, state.user?.name ?? ''))
}

/** Sends the taps made while offline, oldest first. Stops at the first one that cannot be sent yet. */
let flushing = false
export async function flushPending() {
  if (flushing || !state.user || state.pending.length === 0) return
  flushing = true
  try {
    while (state.pending.length > 0) {
      const p = state.pending[0]
      let error: unknown = null
      let refused: string | null = null
      if (p.type === 'on') {
        const r = await backend().rpc('turn_on', { p_appliance: p.targetId, p_minutes: p.minutes, p_force: false })
        error = r.error
        if (!r.error && (r.data as TurnOnResult).ok === false) refused = p.targetId
      } else if (p.type === 'off') {
        error = (await backend().rpc('turn_off', { p_appliance: p.targetId })).error
      } else {
        error = (await backend().rpc('switch_source', { p_home: p.homeId, p_source: p.targetId })).error
      }
      if (error && isNetworkError(error)) {
        set({ online: false })
        return
      }
      const pending = state.pending.slice(1)
      write(PENDING_KEY, pending)
      set({ pending, online: true })
      if (refused) {
        const name = state.board?.appliances.find((a) => a.id === refused)?.name ?? ''
        notify('error', tr('notice.refusedLater', { name }))
      } else if (error) {
        notify('error', tr('notice.sendFailed'))
      }
    }
  } finally {
    flushing = false
  }
  await refresh()
}

/**
 * Asks to switch an appliance on. Resolves to the answer: `ok: false` means it does
 * not fit and nothing changed (ask again with `force` to switch it on anyway).
 */
export async function turnOn(appliance: Appliance, minutes: number | null, force = false): Promise<TurnOnResult> {
  const board = state.board
  if (!board) throw new Error('no board')
  const now = serverNow()
  const source = board.sources.find((s) => s.id === board.home.active_source_id) ?? null
  const local = checkTurnOn(board.appliances, source, appliance, now)
  const answerFromLocal = (ok: boolean): TurnOnResult => ({ ok, forced: ok && !local.fits, load_w: ok ? local.afterW : local.loadW, watts: appliance.watts, limit_w: local.limitW })

  if (!isCloud()) {
    if (!local.fits && !force) return answerFromLocal(false)
    setBoard(applyLocally(board, { type: 'on', targetId: appliance.id, minutes, at: Date.now() }, ''))
    addGuestEvent({ kind: local.fits ? 'on' : 'forced', appliance_id: appliance.id, label: appliance.name, load_w: local.afterW, limit_w: local.limitW })
    return answerFromLocal(true)
  }

  if (!state.online || state.pending.length > 0) {
    // No connection: the device cannot ask the home, so it answers from its last copy and says so.
    if (!local.fits && !force) return answerFromLocal(false)
    queue({ type: 'on', targetId: appliance.id, minutes })
    return answerFromLocal(true)
  }

  const { data, error } = await backend().rpc('turn_on', { p_appliance: appliance.id, p_minutes: minutes, p_force: force })
  if (error) {
    if (isNetworkError(error)) {
      if (!local.fits && !force) return answerFromLocal(false)
      queue({ type: 'on', targetId: appliance.id, minutes })
      return answerFromLocal(true)
    }
    notify('error', error.message)
    throw new Error(error.message)
  }
  const result = data as TurnOnResult
  if (result.ok) setBoard(applyLocally(board, { type: 'on', targetId: appliance.id, minutes, at: Date.now() }, myName()))
  void refresh()
  return result
}

/**
 * Records that the board said "wait": someone tapped an appliance that does not fit.
 * The History tab counts these. Nothing is switched.
 */
export async function noteWait(appliance: Appliance) {
  const board = state.board
  if (!board) return
  if (!isCloud()) {
    const source = board.sources.find((s) => s.id === board.home.active_source_id) ?? null
    const local = checkTurnOn(board.appliances, source, appliance, serverNow())
    addGuestEvent({ kind: 'refused', appliance_id: appliance.id, label: appliance.name, load_w: local.afterW, limit_w: local.limitW })
    return
  }
  // Offline there is nobody to tell; the tap is simply not counted.
  if (!state.online || state.pending.length > 0) return
  const { data, error } = await backend().rpc('note_wait', { p_appliance: appliance.id })
  // {ok: true}: the home has room after all, so this device's copy was old. Fetch the new one.
  if (!error && (data as { ok: boolean } | null)?.ok) void refresh()
}

export async function turnOff(appliance: Appliance) {
  const board = state.board
  if (!board) return
  if (!isCloud()) {
    const next = applyLocally(board, { type: 'off', targetId: appliance.id, minutes: null, at: Date.now() }, '')
    setBoard(next)
    const source = next.sources.find((s) => s.id === next.home.active_source_id) ?? null
    addGuestEvent({ kind: 'off', appliance_id: appliance.id, label: appliance.name, load_w: loadWatts(next.appliances, serverNow()), limit_w: limitWatts(source) })
    return
  }
  if (!state.online || state.pending.length > 0) {
    queue({ type: 'off', targetId: appliance.id, minutes: null })
    return
  }
  setBoard(applyLocally(board, { type: 'off', targetId: appliance.id, minutes: null, at: Date.now() }, myName()))
  const { error } = await backend().rpc('turn_off', { p_appliance: appliance.id })
  if (error) {
    if (isNetworkError(error)) {
      setBoard(board)
      queue({ type: 'off', targetId: appliance.id, minutes: null })
      return
    }
    setBoard(board)
    notify('error', error.message)
    return
  }
  void refresh()
}

export async function switchSource(source: Source) {
  const board = state.board
  if (!board || board.home.active_source_id === source.id) return
  if (!isCloud()) {
    const next = applyLocally(board, { type: 'source', targetId: source.id, minutes: null, at: Date.now() }, '')
    setBoard(next)
    addGuestEvent({ kind: 'source', appliance_id: null, label: source.label, load_w: loadWatts(next.appliances, serverNow()), limit_w: limitWatts(source) })
    return
  }
  if (!state.online || state.pending.length > 0) {
    queue({ type: 'source', targetId: source.id, minutes: null })
    return
  }
  setBoard(applyLocally(board, { type: 'source', targetId: source.id, minutes: null, at: Date.now() }, myName()))
  const { error } = await backend().rpc('switch_source', { p_home: board.home.id, p_source: source.id })
  if (error) {
    setBoard(board)
    if (isNetworkError(error)) {
      queue({ type: 'source', targetId: source.id, minutes: null })
      return
    }
    notify('error', error.message)
    return
  }
  void refresh()
}

function myName(): string {
  return state.board?.members.find((m) => m.user_id === state.user?.id)?.name ?? state.user?.name ?? ''
}

// ---------------------------------------------------------------------------
// Editing appliances and sources
// ---------------------------------------------------------------------------

/** Edits need the connection in a shared home: say so instead of failing silently. */
function editBlocked(): boolean {
  if (isCloud() && !state.online) {
    notify('error', tr('notice.editOffline'))
    return true
  }
  return false
}

function failed(error: { message: string } | null): boolean {
  if (!error) return false
  if (isNetworkError(error)) {
    set({ online: false })
    notify('error', tr('notice.editOffline'))
  } else {
    notify('error', error.message)
  }
  return true
}

export async function addAppliance(input: ApplianceInput): Promise<boolean> {
  const board = state.board
  if (!board || editBlocked()) return false
  const position = board.appliances.reduce((max, a) => Math.max(max, a.position), -1) + 1
  if (!isCloud()) {
    const appliance: Appliance = { id: uuid(), ...input, is_on: false, on_by: null, on_by_name: null, on_at: null, on_until: null, position }
    setBoard({ ...board, appliances: [...board.appliances, appliance] })
    return true
  }
  const { error } = await backend().from('appliances').insert({ home_id: board.home.id, ...input, position })
  if (failed(error)) return false
  await refresh()
  return true
}

export async function updateAppliance(id: string, input: ApplianceInput): Promise<boolean> {
  const board = state.board
  if (!board || editBlocked()) return false
  if (!isCloud()) {
    setBoard({ ...board, appliances: board.appliances.map((a) => (a.id === id ? { ...a, ...input } : a)) })
    return true
  }
  const { error } = await backend().from('appliances').update(input).eq('id', id)
  if (failed(error)) return false
  await refresh()
  return true
}

export async function deleteAppliance(id: string): Promise<boolean> {
  const board = state.board
  if (!board || editBlocked()) return false
  if (!isCloud()) {
    setBoard({ ...board, appliances: board.appliances.filter((a) => a.id !== id) })
    return true
  }
  const { error } = await backend().from('appliances').delete().eq('id', id)
  if (failed(error)) return false
  await refresh()
  return true
}

export async function addSource(input: SourceInput): Promise<boolean> {
  const board = state.board
  if (!board || editBlocked()) return false
  const position = board.sources.reduce((max, s) => Math.max(max, s.position), -1) + 1
  if (!isCloud()) {
    const source: Source = { id: uuid(), ...input, position }
    const home = board.home.active_source_id ? board.home : { ...board.home, active_source_id: source.id }
    setBoard({ ...board, home, sources: [...board.sources, source] })
    return true
  }
  const { error } = await backend().from('sources').insert({ home_id: board.home.id, ...input, position })
  if (failed(error)) return false
  await refresh()
  return true
}

export async function updateSource(id: string, input: SourceInput): Promise<boolean> {
  const board = state.board
  if (!board || editBlocked()) return false
  if (!isCloud()) {
    setBoard({ ...board, sources: board.sources.map((s) => (s.id === id ? { ...s, ...input } : s)) })
    return true
  }
  const { error } = await backend().from('sources').update(input).eq('id', id)
  if (failed(error)) return false
  await refresh()
  return true
}

export async function deleteSource(id: string): Promise<boolean> {
  const board = state.board
  if (!board || editBlocked()) return false
  if (board.sources.length <= 1) {
    notify('error', tr('notice.lastSource'))
    return false
  }
  if (!isCloud()) {
    const sources = board.sources.filter((s) => s.id !== id)
    const home = board.home.active_source_id === id ? { ...board.home, active_source_id: sources[0].id } : board.home
    setBoard({ ...board, home, sources })
    return true
  }
  const wasActive = board.home.active_source_id === id
  const { error } = await backend().from('sources').delete().eq('id', id)
  if (failed(error)) return false
  if (wasActive) {
    const next = board.sources.find((s) => s.id !== id)
    if (next) await backend().rpc('switch_source', { p_home: board.home.id, p_source: next.id })
  }
  await refresh()
  return true
}

export async function renameHome(name: string): Promise<boolean> {
  const board = state.board
  if (!board || editBlocked()) return false
  if (!isCloud()) {
    setBoard({ ...board, home: { ...board.home, name } })
    return true
  }
  const { error } = await backend().from('homes').update({ name }).eq('id', board.home.id)
  if (failed(error)) return false
  set({ homes: state.homes.map((h) => (h.id === board.home.id ? { ...h, name } : h)) })
  await refresh()
  return true
}

// ---------------------------------------------------------------------------
// The device's own board (no account)
// ---------------------------------------------------------------------------

export function createGuestBoard(name: string, sources: SourceInput[], appliances: ApplianceInput[]) {
  const sourceRows: Source[] = sources.map((s, i) => ({ id: uuid(), ...s, position: i }))
  const board: Board = {
    home: { id: 'guest', name, join_code: null, active_source_id: sourceRows[0]?.id ?? null, source_changed_at: new Date().toISOString(), source_changed_by: null },
    sources: sourceRows,
    appliances: appliances.map((a, i) => ({ id: uuid(), ...a, is_on: false, on_by: null, on_by_name: null, on_at: null, on_until: null, position: i })),
    members: [],
  }
  write(GUEST_KEY, board)
  write(GUEST_EVENTS_KEY, [])
  set({ board, homeId: null, syncedAt: null })
  addGuestEvent({ kind: 'source', appliance_id: null, label: sourceRows[0]?.label ?? null, load_w: loadWatts(board.appliances, Date.now()), limit_w: limitWatts(sourceRows[0]) })
}

export function hasGuestBoard(): boolean {
  return read<Board>(GUEST_KEY) !== null
}

export function resetGuestBoard() {
  remove(GUEST_KEY)
  remove(GUEST_EVENTS_KEY)
  if (!state.homeId) set({ board: null })
}

function addGuestEvent(e: Omit<HomeEvent, 'id' | 'at' | 'by_name'>) {
  const events = read<HomeEvent[]>(GUEST_EVENTS_KEY) ?? []
  events.unshift({ ...e, id: uuid(), by_name: null, at: new Date().toISOString() })
  write(GUEST_EVENTS_KEY, events.slice(0, 400))
}

/** The last days of events for the board on screen, newest first. */
export async function loadEvents(days: number): Promise<HomeEvent[] | null> {
  const since = Date.now() - days * 86_400_000
  if (!isCloud()) {
    return (read<HomeEvent[]>(GUEST_EVENTS_KEY) ?? []).filter((e) => Date.parse(e.at) >= since)
  }
  const { data, error } = await backend()
    .from('home_events')
    .select('id, kind, appliance_id, label, by_name, load_w, limit_w, at')
    .eq('home_id', state.homeId)
    .gte('at', new Date(since + state.offsetMs).toISOString())
    .order('at', { ascending: false })
    .limit(1000)
  if (error) {
    if (isNetworkError(error)) set({ online: false })
    return null
  }
  return data as HomeEvent[]
}

// ---------------------------------------------------------------------------
// Account and household
// ---------------------------------------------------------------------------

export async function signUp(name: string, email: string, password: string): Promise<string | null> {
  let { data, error } = await backend().auth.signUp.email({ email, password, name })
  if (error && notReached(error)) {
    // The backend was asleep and did not answer in time. It may have made the account all the
    // same, so signing in is tried first, and the account is asked for again only if that fails.
    await wait(WAKE_RETRY_MS)
    const again = await backend().auth.signIn.email({ email, password })
    if (!again.error) {
      await afterSignIn()
      return null
    }
    if (isNetworkError(again.error)) return authMessage(again.error)
    ;({ data, error } = await backend().auth.signUp.email({ email, password, name }))
  }
  if (error) return authMessage(error)
  if (!data?.session) return tr('auth.checkEmail')
  await afterSignIn()
  return null
}

export async function signIn(email: string, password: string): Promise<string | null> {
  let { error } = await backend().auth.signIn.email({ email, password })
  if (error && notReached(error)) {
    await wait(WAKE_RETRY_MS)
    ;({ error } = await backend().auth.signIn.email({ email, password }))
  }
  if (error) return authMessage(error)
  await afterSignIn()
  return null
}

/** A failure worth one more try: the device is online, but the backend did not answer. */
function notReached(error: unknown): boolean {
  return isNetworkError(error) && navigator.onLine !== false
}

async function afterSignIn() {
  sessionChanges++
  let { data, error } = await backend().auth.getSession()
  if (error && notReached(error)) {
    await wait(WAKE_RETRY_MS)
    ;({ data } = await backend().auth.getSession())
  }
  const u = data?.session?.user
  if (!u) return
  const user: User = { id: u.id, name: u.name ?? '', email: u.email ?? null }
  write('fiveamps.user', user)
  set({ user, online: true })
  await loadHomes()
}

function authMessage(error: { code?: string; message?: string; status?: number }): string {
  if (isNetworkError(error)) return tr('auth.unreachable')
  switch (error.code) {
    case 'INVALID_EMAIL_OR_PASSWORD':
      return tr('auth.wrong')
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
      return tr('auth.exists')
    case 'PASSWORD_TOO_SHORT':
      return tr('auth.short')
    case 'INVALID_EMAIL':
      return tr('auth.badEmail')
    default:
      return error.message || tr('auth.failed')
  }
}

export async function signOut() {
  sessionChanges++
  await backend().auth.signOut()
  for (const h of state.homes) remove(boardKey(h.id))
  remove(HOME_KEY)
  remove('fiveamps.user')
  write(PENDING_KEY, [])
  set({ user: null, homes: [], homeId: null, pending: [], syncedAt: null, board: read<Board>(GUEST_KEY) })
}

export async function selectHome(homeId: string | null) {
  if (homeId === state.homeId) return
  if (homeId === null) {
    const guest = read<Board>(GUEST_KEY)
    if (!guest) return
    remove(HOME_KEY)
    set({ homeId: null, board: guest, syncedAt: null })
    return
  }
  write(HOME_KEY, homeId)
  const cached = read<{ board: Board; syncedAt: number | null }>(boardKey(homeId))
  set({ homeId, board: cached?.board ?? null, syncedAt: cached?.syncedAt ?? null })
  await refresh()
}

/** Turns the device's own board into a shared home. Returns an error message or null. */
export async function shareGuestBoard(memberName: string): Promise<string | null> {
  const guest = read<Board>(GUEST_KEY)
  if (!guest || !state.user) return tr('auth.failed')
  // The active source goes first: create_home makes the first source the active one.
  const sources = [...guest.sources].sort((a, b) => Number(b.id === guest.home.active_source_id) - Number(a.id === guest.home.active_source_id))
  const { data, error } = await backend().rpc('create_home', {
    p_name: guest.home.name,
    p_member_name: memberName,
    p_sources: sources.map((s) => ({ label: s.label, kind: s.kind, limit_amps: s.limit_amps, volts: s.volts })),
    p_appliances: guest.appliances.map((a) => ({ name: a.name, icon: a.icon, watts: a.watts, always_on: a.always_on, default_minutes: a.default_minutes })),
  })
  if (error) return isNetworkError(error) ? tr('auth.unreachable') : error.message
  // The board now lives in the shared home; a second copy on the device would only confuse.
  remove(GUEST_KEY)
  remove(GUEST_EVENTS_KEY)
  await loadHomes(data as string)
  return null
}

export async function createHome(name: string, memberName: string, sources: SourceInput[], appliances: ApplianceInput[]): Promise<string | null> {
  const { data, error } = await backend().rpc('create_home', { p_name: name, p_member_name: memberName, p_sources: sources, p_appliances: appliances })
  if (error) return isNetworkError(error) ? tr('auth.unreachable') : error.message
  await loadHomes(data as string)
  return null
}

export async function joinHome(code: string, memberName: string): Promise<string | null> {
  const { data, error } = await backend().rpc('join_home', { p_code: code, p_member_name: memberName })
  if (error) return isNetworkError(error) ? tr('auth.unreachable') : error.message
  await loadHomes(data as string)
  return null
}

export async function renameMe(name: string): Promise<boolean> {
  if (!state.user || !state.homeId || editBlocked()) return false
  const { error } = await backend().from('home_members').update({ name }).eq('home_id', state.homeId).eq('user_id', state.user.id)
  if (failed(error)) return false
  await refresh()
  return true
}

export async function leaveHome(): Promise<boolean> {
  if (!state.user || !state.homeId || editBlocked()) return false
  const homeId = state.homeId
  const { error } = await backend().from('home_members').delete().eq('home_id', homeId).eq('user_id', state.user.id)
  if (failed(error)) return false
  remove(boardKey(homeId))
  set({ homeId: null })
  await loadHomes()
  return true
}

export async function deleteHome(): Promise<boolean> {
  if (!state.user || !state.homeId || editBlocked()) return false
  const homeId = state.homeId
  const { data, error } = await backend().from('homes').delete().eq('id', homeId).select('id')
  if (failed(error)) return false
  if (!data || data.length === 0) {
    notify('error', tr('notice.onlyCreator'))
    return false
  }
  remove(boardKey(homeId))
  set({ homeId: null })
  await loadHomes()
  return true
}

/** The signed-in user's token, for the app's own /api routes. */
export async function accessToken(): Promise<string | null> {
  const { data } = await backend().auth.getSession()
  return (data?.session as { access_token?: string } | null)?.access_token ?? null
}

export function runningCount(board: Board): number {
  const now = serverNow()
  return board.appliances.filter((a) => !a.always_on && isRunning(a, now)).length
}

// The store uses a few translated sentences; i18n registers its translate function here
// so this file does not import the UI's language state.
let tr: (key: string, vars?: Record<string, string | number>) => string = (key) => key
export function setTranslator(fn: typeof tr) {
  tr = fn
}
