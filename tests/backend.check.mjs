// Checks the deployed backend the way three different people would use it:
// A creates a home, B joins it, C is a stranger, and one client is signed out.
// It proves the row level security policies, the limit check and its race, and the caps.
//
//   node tests/backend.check.mjs            (reads AMPLIFY_BACKEND_URL and
//                                            AMPLIFY_BACKEND_PUBLISHABLE_KEY from .env.local)
//   node tests/backend.check.mjs --timer    also waits 65 s to see a timer free its amps
//
// It signs up three users with @example.com addresses and prints them at the end.
// Delete them afterwards:  aws amplifygen3 backend user delete --env preview --email <email> --yes
import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { createClient } from '@aws-amplifygen3/backend-client-js'

const env = { ...process.env }
try {
  for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const at = line.indexOf('=')
    if (at > 0 && !(line.slice(0, at) in env)) env[line.slice(0, at)] = line.slice(at + 1)
  }
} catch {
  // no .env.local: the two values must be in the environment
}
const url = env.AMPLIFY_BACKEND_URL
const key = env.AMPLIFY_BACKEND_PUBLISHABLE_KEY
if (!url || !key) {
  console.error('Set AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY (or put them in .env.local).')
  process.exit(2)
}

const withTimer = process.argv.includes('--timer')
const run = randomBytes(4).toString('hex')
let passed = 0
let failed = 0
function check(name, ok, detail) {
  if (ok) {
    passed++
    console.log(`  ok    ${name}`)
  } else {
    failed++
    console.log(`  FAIL  ${name}${detail === undefined ? '' : '  -> ' + JSON.stringify(detail)}`)
  }
}

async function person(label) {
  const client = createClient(url, key)
  const email = `fiveamps-check-${run}-${label}@example.com`
  const password = randomBytes(18).toString('base64url')
  const { data, error } = await client.auth.signUp.email({ email, password, name: label.toUpperCase() })
  if (error || !data?.session) throw new Error(`sign-up of ${email} failed: ${error?.message ?? 'no session'}`)
  return { client, email, id: data.session.user.id }
}

const anon = createClient(url, key)
console.log(`Backend: ${new URL(url).host}\nRun: ${run}\n`)

const A = await person('a')
const B = await person('b')
const C = await person('c')
const emails = [A.email, B.email, C.email]
const homes = []

try {
  console.log('Signed out')
  {
    const r = await anon.from('homes').select('id')
    check('cannot read homes', Boolean(r.error) || r.data.length === 0, r.data)
    const e = await anon.from('home_events').select('id')
    check('cannot read events', Boolean(e.error) || e.data.length === 0, e.data)
    const f = await anon.rpc('create_home', { p_name: 'x', p_member_name: 'x', p_sources: [{ label: 'g', limit_amps: 5 }], p_appliances: [] })
    check('cannot create a home', Boolean(f.error), f.data)
  }

  console.log('A creates a home')
  const created = await A.client.rpc('create_home', {
    p_name: `Check ${run}`,
    p_member_name: 'Aya',
    p_sources: [
      { label: 'Generator', kind: 'generator', limit_amps: 5, volts: 230 },
      { label: 'State power', kind: 'grid', limit_amps: 15, volts: 230 },
    ],
    p_appliances: [
      { name: 'Fridge', icon: 'fridge', watts: 150, always_on: true, default_minutes: null },
      { name: 'Washer', icon: 'washer', watts: 500, always_on: false, default_minutes: 60 },
      { name: 'Microwave', icon: 'microwave', watts: 1000, always_on: false, default_minutes: 5 },
      { name: 'Pump', icon: 'pump', watts: 600, always_on: false, default_minutes: 20 },
      { name: 'Heater', icon: 'heater', watts: 600, always_on: false, default_minutes: 20 },
    ],
  })
  check('create_home returns an id', !created.error && typeof created.data === 'string', created.error)
  const home = created.data
  homes.push(home)

  const boardA = (await A.client.rpc('get_board', { p_home: home })).data
  check('A reads the board', boardA?.home?.id === home && boardA.appliances.length === 5 && boardA.sources.length === 2, boardA)
  const code = boardA.home.join_code
  check('the home has a 10-character code', typeof code === 'string' && code.length === 10, code)
  const byName = Object.fromEntries(boardA.appliances.map((a) => [a.name, a.id]))
  const [generator, statePower] = boardA.sources
  check('the first source is the active one', boardA.home.active_source_id === generator.id)

  console.log('B and C before joining')
  {
    const r = await B.client.from('homes').select('id')
    check('B sees no homes', !r.error && r.data.length === 0, r)
    const b = await B.client.rpc('get_board', { p_home: home })
    check('B gets an empty board for A’s home', !b.error && b.data.home === null && b.data.appliances.length === 0, b.data)
    const t = await B.client.rpc('turn_on', { p_appliance: byName.Washer, p_minutes: 10, p_force: false })
    check('B cannot switch A’s appliance on', Boolean(t.error), t.data)
    const i = await B.client.from('appliances').insert({ home_id: home, name: 'Intruder', watts: 100 }).select()
    check('B cannot add an appliance to A’s home', Boolean(i.error) || i.data.length === 0, i.data)
    const s = await B.client.rpc('switch_source', { p_home: home, p_source: statePower.id })
    check('B cannot switch A’s power source', Boolean(s.error), s.data)
    const m = await B.client.from('home_members').insert({ home_id: home, user_id: B.id, name: 'Sneak' }).select()
    check('B cannot add themselves without the code', Boolean(m.error), m.data)
    const w = await B.client.rpc('join_home', { p_code: 'AAAAAAAAAA', p_member_name: 'Bassel' })
    check('a wrong code is refused', Boolean(w.error), w.data)
    console.log(`        (message shown for a wrong code: "${w.error?.message}")`)
  }

  console.log('B joins with the code')
  {
    const j = await B.client.rpc('join_home', { p_code: code.toLowerCase(), p_member_name: 'Bassel' })
    check('join_home accepts the code in any letter case', !j.error && j.data === home, j.error)
    const b = (await B.client.rpc('get_board', { p_home: home })).data
    check('B now reads the board with both members', b.home?.id === home && b.members.length === 2, b.members)
  }

  console.log('The limit: 5 A x 230 V = 1150 W, fridge always on (150 W)')
  {
    const on = (await A.client.rpc('turn_on', { p_appliance: byName.Washer, p_minutes: 30, p_force: false })).data
    check('washer (500 W) fits: 650 W of 1150 W', on.ok === true && on.load_w === 650 && on.limit_w === 1150, on)
    const no = (await B.client.rpc('turn_on', { p_appliance: byName.Microwave, p_minutes: 5, p_force: false })).data
    check('microwave (1000 W) is refused', no.ok === false && no.load_w === 650 && no.watts === 1000, no)
    const still = (await A.client.rpc('get_board', { p_home: home })).data
    check('a refusal changes nothing', still.appliances.find((a) => a.name === 'Microwave').is_on === false)
    const refusedBefore = (await A.client.from('home_events').select('id').eq('home_id', home).eq('kind', 'refused')).data.length
    const wait = (await B.client.rpc('note_wait', { p_appliance: byName.Microwave })).data
    check('note_wait answers with the home’s numbers when it does not fit', wait.ok === false && wait.load_w === 650 && wait.watts === 1000 && wait.limit_w === 1150, wait)
    const room = (await B.client.rpc('note_wait', { p_appliance: byName.Fridge })).data
    const refusedAfter = (await A.client.from('home_events').select('id').eq('home_id', home).eq('kind', 'refused')).data.length
    check('note_wait records one "wait", and none for an appliance that fits', room.ok === true && refusedAfter === refusedBefore + 1, { room, refusedBefore, refusedAfter })
    const stillOff = (await A.client.rpc('get_board', { p_home: home })).data
    check('note_wait switches nothing', stillOff.appliances.find((a) => a.name === 'Microwave').is_on === false)
    const strangerWait = await C.client.rpc('note_wait', { p_appliance: byName.Microwave })
    const anonWait = await anon.rpc('note_wait', { p_appliance: byName.Microwave })
    check('note_wait is refused to a stranger and to a signed-out client', Boolean(strangerWait.error) && Boolean(anonWait.error), { s: strangerWait.data, a: anonWait.data })
    const forced = (await B.client.rpc('turn_on', { p_appliance: byName.Microwave, p_minutes: 5, p_force: true })).data
    check('"anyway" switches it on and is marked as forced', forced.ok === true && forced.forced === true && forced.load_w === 1650, forced)
    await B.client.rpc('turn_off', { p_appliance: byName.Microwave })
    await A.client.rpc('turn_off', { p_appliance: byName.Washer })
    const after = (await A.client.rpc('get_board', { p_home: home })).data
    check('both are off again', after.appliances.every((a) => !a.is_on))
  }

  console.log('Two people at the same moment (pump and heater, 600 W each; only one fits)')
  {
    let both = 0
    let exactlyOne = 0
    const rounds = 8
    for (let i = 0; i < rounds; i++) {
      const [x, y] = await Promise.all([
        A.client.rpc('turn_on', { p_appliance: byName.Pump, p_minutes: 5, p_force: false }),
        B.client.rpc('turn_on', { p_appliance: byName.Heater, p_minutes: 5, p_force: false }),
      ])
      const count = Number(x.data?.ok === true) + Number(y.data?.ok === true)
      if (count === 2) both++
      if (count === 1) exactlyOne++
      await Promise.all([A.client.rpc('turn_off', { p_appliance: byName.Pump }), B.client.rpc('turn_off', { p_appliance: byName.Heater })])
    }
    check(`in ${rounds} rounds exactly one was accepted every time`, exactlyOne === rounds && both === 0, { exactlyOne, both })
  }

  console.log('Columns and rows the Data API must refuse')
  {
    const u = await A.client.from('appliances').update({ is_on: true }).eq('id', byName.Washer).select()
    check('nobody can set is_on directly', Boolean(u.error), u.data)
    const after = (await A.client.rpc('get_board', { p_home: home })).data
    check('the washer is still off', after.appliances.find((a) => a.name === 'Washer').is_on === false)
    const c = await A.client.from('homes').update({ join_code: 'HACKED0000' }).eq('id', home).select()
    check('nobody can change the join code', Boolean(c.error), c.data)
    const e = await A.client.from('home_events').insert({ home_id: home, kind: 'on', label: 'fake' }).select()
    check('nobody can write the event log directly', Boolean(e.error), e.data)
    const d = await B.client.from('homes').delete().eq('id', home).select()
    check('a member who is not the creator cannot delete the home', !d.error && d.data.length === 0, d)
    const n = await B.client.from('home_members').update({ name: 'Renamed by B' }).eq('home_id', home).eq('user_id', A.id).select()
    check('B cannot rename A', !n.error && n.data.length === 0, n)
    const k = await B.client.from('home_members').delete().eq('home_id', home).eq('user_id', A.id).select()
    check('B cannot remove A', !k.error && k.data.length === 0, k)
    const s = await A.client.from('scan_log').select('id')
    check('nobody can read the scan log', Boolean(s.error), s.data)
  }

  console.log('What members may do')
  {
    const s = await B.client.rpc('switch_source', { p_home: home, p_source: statePower.id })
    check('B switches the home to state power', !s.error && s.data.limit_w === 3450, s.error ?? s.data)
    const b = (await A.client.rpc('get_board', { p_home: home })).data
    check('A sees the new source and who set it', b.home.active_source_id === statePower.id && b.home.source_changed_by === 'Bassel', b.home)
    const on = (await A.client.rpc('turn_on', { p_appliance: byName.Microwave, p_minutes: null, p_force: false })).data
    check('the microwave fits on state power', on.ok === true && on.limit_w === 3450, on)
    await A.client.rpc('turn_off', { p_appliance: byName.Microwave })
    const add = await B.client.from('appliances').insert({ home_id: home, name: 'Kettle', icon: 'kettle', watts: 3000, default_minutes: 5, position: 9 }).select('id')
    check('B adds an appliance', !add.error && add.data.length === 1, add.error)
    const edit = await A.client.from('appliances').update({ watts: 2200 }).eq('id', add.data?.[0]?.id).select('watts')
    check('A corrects its watts', !edit.error && edit.data[0]?.watts === 2200, edit.error)
    const bad = await A.client.from('appliances').update({ watts: 0 }).eq('id', add.data?.[0]?.id).select('watts')
    check('zero watts is refused', Boolean(bad.error), bad.data)
    const ev = await A.client.from('home_events').select('kind, label, by_name, load_w, limit_w').eq('home_id', home).order('at', { ascending: false })
    const kinds = new Set((ev.data ?? []).map((e) => e.kind))
    check('the event log has on, off, refused, forced and source', ['on', 'off', 'refused', 'forced', 'source'].every((k) => kinds.has(k)), [...kinds])
    const evC = await C.client.from('home_events').select('id').eq('home_id', home)
    check('C reads no events of this home', !evC.error && evC.data.length === 0, evC)
    const srcC = await C.client.from('sources').select('id').eq('home_id', home)
    check('C reads no sources of this home', !srcC.error && srcC.data.length === 0, srcC)
  }

  console.log('Caps')
  {
    const rows = Array.from({ length: 60 }, (_, i) => ({ home_id: home, name: `Bulk ${i}`, watts: 10, position: 100 + i }))
    const many = await A.client.from('appliances').insert(rows).select('id')
    check('a 61st appliance is refused (6 exist, 60 more in one request)', Boolean(many.error), many.data?.length)
    const count = await A.client.from('appliances').select('id', { count: 'exact', head: true }).eq('home_id', home)
    check('the home still has 6 appliances', count.count === 6, count.count)
    let sourceError = null
    for (let i = 0; i < 5 && !sourceError; i++) {
      const r = await A.client.from('sources').insert({ home_id: home, label: `Extra ${i}`, kind: 'other', limit_amps: 10, volts: 230, position: 10 + i }).select('id')
      sourceError = r.error
    }
    check('a 7th power source is refused', Boolean(sourceError))
    let scanOk = 0
    let scanLast = null
    for (let i = 0; i < 11; i++) {
      const r = await C.client.rpc('consume_scan')
      scanLast = r.data
      if (r.data?.ok) scanOk++
    }
    check('the 11th label scan in a day is refused', scanOk === 10 && scanLast?.ok === false && scanLast?.reason === 'USER_LIMIT', { scanOk, scanLast })
    let homeError = null
    let made = 0
    for (let i = 0; i < 6 && !homeError; i++) {
      const r = await C.client.rpc('create_home', { p_name: `Cap ${run} ${i}`, p_member_name: 'Carla', p_sources: [{ label: 'G', kind: 'generator', limit_amps: 5, volts: 230 }], p_appliances: [] })
      homeError = r.error
      if (!r.error) {
        made++
        homes.push(r.data)
      }
    }
    check('a 6th home for one person is refused', made === 5 && Boolean(homeError), { made })
    console.log(`        (message shown: "${homeError?.message}")`)
  }

  if (withTimer) {
    console.log('A timer frees its amps (waits 65 s)')
    await B.client.rpc('switch_source', { p_home: home, p_source: generator.id })
    const first = (await A.client.rpc('turn_on', { p_appliance: byName.Pump, p_minutes: 1, p_force: false })).data
    const blocked = (await B.client.rpc('turn_on', { p_appliance: byName.Heater, p_minutes: 1, p_force: false })).data
    check('while the pump’s minute runs, the heater is refused', first.ok === true && blocked.ok === false, { first, blocked })
    await new Promise((resolve) => setTimeout(resolve, 65_000))
    const now = (await B.client.rpc('turn_on', { p_appliance: byName.Heater, p_minutes: 1, p_force: false })).data
    check('after the minute, the heater fits', now.ok === true && now.load_w === 750, now)
    await B.client.rpc('turn_off', { p_appliance: byName.Heater })
  }

  console.log('Leaving and deleting')
  {
    const l = await B.client.from('home_members').delete().eq('home_id', home).eq('user_id', B.id).select()
    check('B leaves the home', !l.error && l.data.length === 1, l.error)
    const b = (await B.client.rpc('get_board', { p_home: home })).data
    check('B no longer reads the board', b.home === null && b.appliances.length === 0)
  }
} finally {
  // Remove what the check created, home by home, each by its creator.
  for (const id of homes) {
    const a = await A.client.from('homes').delete().eq('id', id).select('id')
    if (!a.data?.length) await C.client.from('homes').delete().eq('id', id).select('id')
  }
  const left = await A.client.from('homes').select('id')
  const leftC = await C.client.from('homes').select('id')
  check('the homes made by this check are deleted', left.data?.length === 0 && leftC.data?.length === 0, { a: left.data, c: leftC.data })
}

console.log(`\n${passed} passed, ${failed} failed`)
console.log('Test users to delete:')
for (const e of emails) console.log('  ' + e)
process.exit(failed === 0 ? 0 : 1)
