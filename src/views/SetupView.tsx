import { useState } from 'react'
import { ApplianceIcon } from '../components/Icon'
import { formatWatts, ltr } from '../lib/budget'
import { CATALOG, PRESETS, SAMPLE_HOME } from '../lib/catalog'
import { useT } from '../lib/i18n'
import { createGuestBoard, type ApplianceInput, type SourceInput } from '../lib/store'

export function SetupView({ onJoin }: { onJoin: () => void }) {
  const t = useT()
  const [name, setName] = useState('')
  const [preset, setPreset] = useState<string>('gen5')
  const [customAmps, setCustomAmps] = useState('16')
  const [customVolts, setCustomVolts] = useState('230')
  const [second, setSecond] = useState(false)
  const [secondLabel, setSecondLabel] = useState('')
  const [secondAmps, setSecondAmps] = useState('15')
  const [picked, setPicked] = useState<Set<string>>(new Set(['fridge', 'light', 'router', 'tv', 'washer', 'water-heater']))
  const [error, setError] = useState<string | null>(null)

  const toggle = (key: string) => {
    const next = new Set(picked)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setPicked(next)
  }

  const open = () => {
    const sources: SourceInput[] = []
    if (preset === 'custom') {
      const amps = Number(customAmps)
      const volts = Number(customVolts)
      if (!(amps > 0 && amps <= 400) || !(volts >= 90 && volts <= 260)) {
        setError(t('setup.badLimit'))
        return
      }
      sources.push({ label: t('setup.mainSource'), kind: 'other', limit_amps: amps, volts })
    } else {
      const p = PRESETS.find((x) => x.key === preset)!
      sources.push({ label: t(`preset.${p.key}.label`), kind: p.kind, limit_amps: p.amps, volts: p.volts })
    }
    if (second) {
      const amps = Number(secondAmps)
      if (!(amps > 0 && amps <= 400)) {
        setError(t('setup.badLimit'))
        return
      }
      sources.push({ label: secondLabel.trim() || t('setup.secondDefault'), kind: 'grid', limit_amps: amps, volts: sources[0].volts })
    }
    const appliances: ApplianceInput[] = CATALOG.filter((c) => picked.has(c.key)).map((c) => ({
      name: t(`cat.${c.key}`),
      icon: c.icon,
      watts: c.watts,
      always_on: c.always_on,
      default_minutes: c.default_minutes,
    }))
    createGuestBoard(name.trim() || t('setup.defaultName'), sources, appliances)
  }

  const sample = () => {
    createGuestBoard(
      t('sample.name'),
      SAMPLE_HOME.sources.map((s) => ({ ...s, label: t(s.label) })),
      SAMPLE_HOME.appliances.map((key) => {
        const c = CATALOG.find((x) => x.key === key)!
        return { name: t(`cat.${c.key}`), icon: c.icon, watts: c.watts, always_on: c.always_on, default_minutes: c.default_minutes }
      }),
    )
  }

  return (
    <div className="setup">
      <header className="setup__hero">
        <p className="eyebrow">{t('app.name')}</p>
        <h1>{t('setup.title')}</h1>
        <p>{t('setup.intro')}</p>
        <div className="setup__shortcuts">
          <button className="button button--primary" onClick={sample}>
            {t('setup.sample')}
          </button>
          <button className="button button--ghost" onClick={onJoin}>
            {t('setup.join')}
          </button>
        </div>
      </header>

      <section className="panel">
        <h2>{t('setup.step1')}</h2>
        <div className="choices" role="radiogroup" aria-label={t('setup.step1')}>
          {PRESETS.map((p) => (
            <button key={p.key} role="radio" aria-checked={preset === p.key} className={`choice ${preset === p.key ? 'is-active' : ''}`} onClick={() => setPreset(p.key)}>
              <strong>{t(`preset.${p.key}.title`)}</strong>
              <span>{t(`preset.${p.key}.hint`)}</span>
            </button>
          ))}
          <button role="radio" aria-checked={preset === 'custom'} className={`choice ${preset === 'custom' ? 'is-active' : ''}`} onClick={() => setPreset('custom')}>
            <strong>{t('preset.custom.title')}</strong>
            <span>{t('preset.custom.hint')}</span>
          </button>
        </div>
        {preset === 'custom' && (
          <div className="fields fields--row">
            <label>
              {t('field.amps')}
              <input inputMode="decimal" value={customAmps} onChange={(e) => setCustomAmps(e.target.value)} />
            </label>
            <label>
              {t('field.volts')}
              <input inputMode="numeric" value={customVolts} onChange={(e) => setCustomVolts(e.target.value)} />
            </label>
          </div>
        )}
        <label className="check">
          <input type="checkbox" checked={second} onChange={(e) => setSecond(e.target.checked)} />
          <span>{t('setup.second')}</span>
        </label>
        {second && (
          <div className="fields fields--row">
            <label>
              {t('field.sourceLabel')}
              <input value={secondLabel} placeholder={t('setup.secondDefault')} maxLength={40} onChange={(e) => setSecondLabel(e.target.value)} />
            </label>
            <label>
              {t('field.amps')}
              <input inputMode="decimal" value={secondAmps} onChange={(e) => setSecondAmps(e.target.value)} />
            </label>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>{t('setup.step2')}</h2>
        <p className="muted">{t('setup.step2hint')}</p>
        <ul className="picklist">
          {CATALOG.map((c) => (
            <li key={c.key}>
              <button className={`pick ${picked.has(c.key) ? 'is-active' : ''}`} aria-pressed={picked.has(c.key)} onClick={() => toggle(c.key)}>
                <ApplianceIcon name={c.icon} size={18} />
                <span>{t(`cat.${c.key}`)}</span>
                <small>{ltr(formatWatts(c.watts))}</small>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2>{t('setup.step3')}</h2>
        <div className="fields">
          <label>
            {t('field.homeName')}
            <input value={name} placeholder={t('setup.defaultName')} maxLength={60} onChange={(e) => setName(e.target.value)} />
          </label>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button button--primary button--wide" onClick={open}>
          {t('setup.done')}
        </button>
        <p className="muted small">{t('setup.private')}</p>
      </section>
    </div>
  )
}
