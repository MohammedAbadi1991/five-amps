import { Camera, Pencil, Plus, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { ApplianceIcon } from '../components/Icon'
import { APPLIANCE_ICONS } from '../components/icons'
import { Sheet } from '../components/Sheet'
import { ampsOf, formatAmps, formatWatts, ltr } from '../lib/budget'
import { CATALOG } from '../lib/catalog'
import { useT } from '../lib/i18n'
import { scanLabel, type ScanResult } from '../lib/scan'
import { addAppliance, deleteAppliance, updateAppliance, useStore, type ApplianceInput } from '../lib/store'
import type { Appliance, Board } from '../lib/types'

/** Household sockets give 10 to 20 A; a number above this is almost always a slipped digit. */
const SOCKET_MAX_AMPS = 32

export function AppliancesView({ board }: { board: Board }) {
  const t = useT()
  const [editing, setEditing] = useState<Appliance | 'new' | null>(null)
  const source = board.sources.find((s) => s.id === board.home.active_source_id) ?? board.sources[0]
  const volts = source?.volts ?? 220

  return (
    <div className="page">
      <header className="page__head">
        <h1>{t('appliances.title')}</h1>
        <button className="button button--primary" onClick={() => setEditing('new')}>
          <Plus size={18} aria-hidden="true" /> {t('appliances.add')}
        </button>
      </header>
      <p className="muted">{t('appliances.intro', { volts })}</p>

      {board.appliances.length === 0 ? (
        <p className="empty">{t('appliances.empty')}</p>
      ) : (
        <ul className="rows">
          {board.appliances.map((a) => (
            <li key={a.id} className="row">
              <span className="row__icon">
                <ApplianceIcon name={a.icon} />
              </span>
              <span className="row__main">
                <strong>{a.name}</strong>
                <span>
                  {ltr(`${formatWatts(a.watts)} · ${formatAmps(ampsOf(a.watts, volts))} A`)}
                  {a.always_on ? ` · ${t('tile.alwaysOn')}` : a.default_minutes ? ` · ${t('appliances.timer', { n: a.default_minutes })}` : ''}
                </span>
              </span>
              <button className="icon-button" onClick={() => setEditing(a)} aria-label={t('appliances.edit', { name: a.name })}>
                <Pencil size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="muted small">{t('appliances.note')}</p>

      {editing && <ApplianceSheet appliance={editing === 'new' ? null : editing} volts={volts} onClose={() => setEditing(null)} />}
    </div>
  )
}

function ApplianceSheet({ appliance, volts, onClose }: { appliance: Appliance | null; volts: number; onClose: () => void }) {
  const t = useT()
  const state = useStore()
  const [name, setName] = useState(appliance?.name ?? '')
  const [icon, setIcon] = useState(appliance?.icon ?? 'plug')
  const [unit, setUnit] = useState<'W' | 'A'>('W')
  const [value, setValue] = useState(appliance ? String(appliance.watts) : '')
  const [alwaysOn, setAlwaysOn] = useState(appliance?.always_on ?? false)
  const [minutes, setMinutes] = useState(appliance?.default_minutes ? String(appliance.default_minutes) : '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [scan, setScan] = useState<{ state: 'idle' | 'working' | 'done' | 'failed'; result?: ScanResult; message?: string }>({ state: 'idle' })
  const file = useRef<HTMLInputElement>(null)

  const watts = (() => {
    const n = Number(value.replace(',', '.'))
    if (!Number.isFinite(n) || n <= 0) return null
    return Math.round(unit === 'W' ? n : n * volts)
  })()

  const save = async () => {
    if (!name.trim()) return setError(t('form.needName'))
    if (watts === null || watts < 1 || watts > 30000) return setError(t('form.needWatts'))
    const mins = minutes.trim() === '' ? null : Math.round(Number(minutes))
    if (mins !== null && !(mins >= 1 && mins <= 1440)) return setError(t('form.badMinutes'))
    const input: ApplianceInput = { name: name.trim().slice(0, 40), icon, watts, always_on: alwaysOn, default_minutes: alwaysOn ? null : mins }
    setBusy(true)
    const ok = appliance ? await updateAppliance(appliance.id, input) : await addAppliance(input)
    setBusy(false)
    if (ok) onClose()
  }

  const onPhoto = async (f: File | undefined) => {
    if (!f) return
    setScan({ state: 'working' })
    const outcome = await scanLabel(f)
    if (!outcome.ok) {
      setScan({ state: 'failed', message: t(`scan.${outcome.reason}`) })
      return
    }
    const r = outcome.result
    setScan({ state: 'done', result: r })
    if (r.watts) {
      setUnit('W')
      setValue(String(r.watts))
    } else if (r.amps) {
      setUnit('A')
      setValue(String(r.amps))
    }
    if (r.appliance && !name.trim()) setName(r.appliance.slice(0, 40))
  }

  const canScan = Boolean(state.user)

  return (
    <Sheet title={appliance ? t('appliances.editTitle') : t('appliances.addTitle')} onClose={onClose}>
      {!appliance && (
        <>
          <p className="sheet__label">{t('form.quick')}</p>
          <div className="chips chips--strip">
            {CATALOG.map((c) => (
              <button
                key={c.key}
                className="chip"
                onClick={() => {
                  setName(t(`cat.${c.key}`))
                  setIcon(c.icon)
                  setUnit('W')
                  setValue(String(c.watts))
                  setAlwaysOn(c.always_on)
                  setMinutes(c.default_minutes ? String(c.default_minutes) : '')
                }}
              >
                {t(`cat.${c.key}`)}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="scan">
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => void onPhoto(e.target.files?.[0])} />
        <button className="button button--ghost" disabled={!canScan || scan.state === 'working'} onClick={() => file.current?.click()}>
          <Camera size={18} aria-hidden="true" /> {scan.state === 'working' ? t('scan.working') : t('scan.button')}
        </button>
        <p className="muted small">{canScan ? t('scan.hint') : t('scan.signIn')}</p>
        {scan.state === 'failed' && (
          <p className="form-error" role="alert">
            {scan.message}
          </p>
        )}
        {scan.state === 'done' && scan.result && (
          <p className="scan__result" role="status">
            {scan.result.watts || scan.result.amps
              ? t('scan.found', {
                  what: ltr(
                    [scan.result.watts ? `${scan.result.watts} W` : null, scan.result.amps ? `${scan.result.amps} A` : null, scan.result.volts ? `${scan.result.volts} V` : null]
                      .filter(Boolean)
                      .join(', '),
                  ),
                })
              : t('scan.nothing')}
            {scan.result.quote ? <span className="scan__quote">“{scan.result.quote}”</span> : null}
          </p>
        )}
      </div>

      <div className="fields">
        <label>
          {t('field.name')}
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="fields fields--row">
          <label>
            {unit === 'W' ? t('field.watts') : t('field.amps')}
            <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
          </label>
          <div className="unit" role="group" aria-label={t('field.unit')}>
            <button className={`chip ${unit === 'W' ? 'is-active' : ''}`} aria-pressed={unit === 'W'} onClick={() => setUnit('W')}>
              W
            </button>
            <button className={`chip ${unit === 'A' ? 'is-active' : ''}`} aria-pressed={unit === 'A'} onClick={() => setUnit('A')}>
              A
            </button>
          </div>
        </div>
        {watts !== null && (
          <p className="muted small">{t('form.equals', { watts: ltr(formatWatts(watts)), amps: formatAmps(ampsOf(watts, volts)), volts })}</p>
        )}
        {watts !== null && ampsOf(watts, volts) > SOCKET_MAX_AMPS && (
          // Catches a slipped digit, typed or read from a photo: 15,000 W where the label says 1,500 W.
          <p className="form-warn" role="status">
            {t('form.tooBig', { amps: ltr(`${formatAmps(ampsOf(watts, volts))} A`) })}
          </p>
        )}
        <label className="check">
          <input type="checkbox" checked={alwaysOn} onChange={(e) => setAlwaysOn(e.target.checked)} />
          <span>{t('field.alwaysOn')}</span>
        </label>
        {!alwaysOn && (
          <label>
            {t('field.minutes')}
            <input inputMode="numeric" value={minutes} placeholder={t('field.minutesNone')} onChange={(e) => setMinutes(e.target.value)} />
          </label>
        )}
        <div>
          <span className="sheet__label">{t('field.icon')}</span>
          <div className="icons" role="radiogroup" aria-label={t('field.icon')}>
            {Object.keys(APPLIANCE_ICONS).map((key) => (
              <button key={key} role="radio" aria-checked={icon === key} aria-label={key} className={`icon-pick ${icon === key ? 'is-active' : ''}`} onClick={() => setIcon(key)}>
                <ApplianceIcon name={key} size={20} />
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="sheet__actions">
        {appliance && (
          <button
            className="button button--danger-ghost"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              const ok = await deleteAppliance(appliance.id)
              setBusy(false)
              if (ok) onClose()
            }}
          >
            <Trash2 size={18} aria-hidden="true" /> {t('common.delete')}
          </button>
        )}
        <button className="button button--primary" disabled={busy} onClick={() => void save()}>
          {t('common.save')}
        </button>
      </div>
    </Sheet>
  )
}
