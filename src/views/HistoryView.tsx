import { ArrowDownToLine, ArrowUpFromLine, Hand, PlugZap, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ampsOf, formatAmps, hoursBySource } from '../lib/budget'
import { formatDay, formatTime, useT } from '../lib/i18n'
import { loadEvents, useStore } from '../lib/store'
import type { Board, HomeEvent, SourceKind } from '../lib/types'

const DAYS = 7

export function HistoryView({ board }: { board: Board }) {
  const t = useT()
  const state = useStore()
  const [events, setEvents] = useState<HomeEvent[] | null | 'loading'>('loading')
  const [loadedAt, setLoadedAt] = useState(0)
  const volts = board.sources.find((s) => s.id === board.home.active_source_id)?.volts ?? board.sources[0]?.volts ?? 220

  const signature = board.home.active_source_id + board.home.source_changed_at + board.appliances.map((a) => (a.is_on ? a.on_at : '-')).join('')

  useEffect(() => {
    let live = true
    void loadEvents(DAYS).then((list) => {
      if (!live) return
      setLoadedAt(Date.now())
      setEvents(list)
    })
    return () => {
      live = false
    }
    // Reload when another board is opened or a switch on this one changed.
  }, [state.homeId, signature])

  if (events === 'loading') {
    return (
      <div className="page">
        <header className="page__head">
          <h1>{t('history.title')}</h1>
        </header>
        <p className="muted">{t('history.loading')}</p>
      </div>
    )
  }
  if (events === null) {
    return (
      <div className="page">
        <header className="page__head">
          <h1>{t('history.title')}</h1>
        </header>
        <p className="empty">{t('history.unavailable')}</p>
      </div>
    )
  }

  const days = hoursBySource(events, loadedAt - DAYS * 86_400_000, loadedAt)
  const kindOf = new Map<string, SourceKind>(board.sources.map((s) => [s.label, s.kind]))
  const waits = events.filter((e) => e.kind === 'refused').length
  const forced = events.filter((e) => e.kind === 'forced').length

  return (
    <div className="page">
      <header className="page__head">
        <h1>{t('history.title')}</h1>
      </header>

      <section className="panel">
        <p className="stat">
          <Hand size={18} aria-hidden="true" /> {t('history.waits', { n: waits })}
        </p>
        {forced > 0 && (
          <p className="stat stat--warn">
            <TriangleAlert size={18} aria-hidden="true" /> {t('history.forced', { n: forced })}
          </p>
        )}
      </section>

      <section className="panel">
        <h2>{t('history.hours')}</h2>
        <p className="muted">{t('history.hoursHint')}</p>
        {days.length === 0 ? (
          <p className="empty">{t('history.noHours')}</p>
        ) : (
          <ul className="days">
            {days.map((d) => (
              <li key={d.day} className="day">
                <span className="day__label">{formatDay(d.day)}</span>
                <span className="day__bar" aria-hidden="true">
                  {Object.entries(d.hours).map(([label, h]) => (
                    <span key={label} className={`day__part day__part--${kindOf.get(label) ?? 'other'}`} style={{ flexGrow: h }} />
                  ))}
                  <span className="day__part day__part--none" style={{ flexGrow: Math.max(0, 24 - Object.values(d.hours).reduce((a, b) => a + b, 0)) }} />
                </span>
                <span className="day__values">
                  {Object.entries(d.hours)
                    .map(([label, h]) => `${label} ${t('history.hoursValue', { h: h.toFixed(1) })}`)
                    .join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>{t('history.events')}</h2>
        {events.length === 0 ? (
          <p className="empty">{t('history.none')}</p>
        ) : (
          <ul className="events">
            {events.slice(0, 200).map((e) => (
              <li key={e.id} className={`event event--${e.kind}`}>
                <span className="event__icon" aria-hidden="true">
                  {e.kind === 'on' && <ArrowUpFromLine size={16} />}
                  {e.kind === 'off' && <ArrowDownToLine size={16} />}
                  {e.kind === 'refused' && <Hand size={16} />}
                  {e.kind === 'forced' && <TriangleAlert size={16} />}
                  {e.kind === 'source' && <PlugZap size={16} />}
                </span>
                <span className="event__main">
                  <span>{t(e.by_name || e.kind === 'source' ? `ev.${e.kind}` : `ev.${e.kind}.anon`, { who: e.by_name ?? '', what: e.label ?? '' })}</span>
                  {e.load_w !== null && e.limit_w !== null && (
                    <small>{t('ev.load', { load: formatAmps(ampsOf(e.load_w, volts)), limit: formatAmps(ampsOf(e.limit_w, volts)) })}</small>
                  )}
                </span>
                <time dateTime={e.at}>{formatTime(e.at)}</time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
