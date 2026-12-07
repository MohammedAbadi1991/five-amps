import { Clock, TriangleAlert } from 'lucide-react'
import { Fragment, useState } from 'react'
import { Gauge } from '../components/Gauge'
import { ApplianceIcon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import { ampsOf, checkTurnOn, formatAmps, formatWatts, isRunning, level, limitWatts, loadWatts, ltr, minutesLeft, suggestOff } from '../lib/budget'
import { formatTime, useT } from '../lib/i18n'
import { noteWait, notify, serverNow, switchSource, turnOff, turnOn, useStore } from '../lib/store'
import type { Appliance, Board, Source, TurnOnResult } from '../lib/types'

const DURATIONS = [5, 15, 30, 60, 120]

export function BoardView({ board }: { board: Board }) {
  const t = useT()
  const state = useStore()
  const now = serverNow()
  const source = board.sources.find((s) => s.id === board.home.active_source_id) ?? null
  const volts = source?.volts ?? board.sources[0]?.volts ?? 220
  const limitW = limitWatts(source)
  const loadW = loadWatts(board.appliances, now)
  const lvl = level(loadW, limitW)
  const [asking, setAsking] = useState<Appliance | null>(null)

  const switchable = board.appliances.filter((a) => !a.always_on)
  const always = board.appliances.filter((a) => a.always_on)
  const alwaysW = always.reduce((sum, a) => sum + a.watts, 0)
  const pendingIds = new Set(state.pending.filter((p) => p.homeId === board.home.id).map((p) => p.targetId))

  return (
    <div className="board">
      <section className={`panel meter meter--${lvl}`}>
        <Gauge loadW={loadW} limitW={limitW} volts={volts} />
        {lvl === 'over' && (
          <p className="meter__alert" role="alert">
            <TriangleAlert size={18} aria-hidden="true" />
            {t('over.advice')}
          </p>
        )}
        <SourceSwitch board={board} active={source} />
      </section>

      <section aria-label={t('board.appliances')}>
        {switchable.length === 0 ? (
          <p className="empty">{t('board.empty')}</p>
        ) : (
          <ul className="tiles">
            {switchable.map((a) => (
              <li key={a.id}>
                <Tile
                  appliance={a}
                  volts={volts}
                  now={now}
                  fits={checkTurnOn(board.appliances, source, a, now)}
                  pending={pendingIds.has(a.id)}
                  onTap={() => {
                    if (isRunning(a, now)) {
                      void turnOff(a)
                    } else {
                      // The board is about to say "wait": the History tab counts that.
                      if (!checkTurnOn(board.appliances, source, a, now).fits) void noteWait(a)
                      setAsking(a)
                    }
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {always.length > 0 && (
        <section className="always" aria-label={t('board.always')}>
          <h3>
            {t('board.always')} <span>{ltr(`${formatAmps(ampsOf(alwaysW, volts))} A`)}</span>
          </h3>
          <p>
            {always.map((a, i) => (
              // Each item is its own direction island, so a name and its watts stay together in Arabic.
              <Fragment key={a.id}>
                {i > 0 && ' · '}
                <bdi>
                  {a.name} {ltr(formatWatts(a.watts))}
                </bdi>
              </Fragment>
            ))}
          </p>
        </section>
      )}

      {asking && <TurnOnSheet board={board} source={source} appliance={asking} volts={volts} onClose={() => setAsking(null)} />}
    </div>
  )
}

function SourceSwitch({ board, active }: { board: Board; active: Source | null }) {
  const t = useT()
  return (
    <div className="sources">
      <div className="sources__row" role="group" aria-label={t('source.title')}>
        {board.sources.map((s) => (
          <button
            key={s.id}
            className={`source source--${s.kind} ${s.id === active?.id ? 'is-active' : ''}`}
            aria-pressed={s.id === active?.id}
            onClick={() => void switchSource(s)}
          >
            <span className="source__label">{s.label}</span>
            <span className="source__limit">{ltr(`${formatAmps(s.limit_amps)} A`)}</span>
          </button>
        ))}
      </div>
      {active ? (
        <p className="sources__since">
          {t('source.since', { time: formatTime(board.home.source_changed_at) })}
          {board.home.source_changed_by ? ` · ${t('source.by', { name: board.home.source_changed_by })}` : ''}
        </p>
      ) : (
        <p className="sources__since">{t('gauge.noSource')}</p>
      )}
    </div>
  )
}

interface TileProps {
  appliance: Appliance
  volts: number
  now: number
  fits: ReturnType<typeof checkTurnOn>
  pending: boolean
  onTap: () => void
}

function Tile({ appliance: a, volts, now, fits, pending, onTap }: TileProps) {
  const t = useT()
  const on = isRunning(a, now)
  const left = minutesLeft(a, now)
  const blocked = !on && !fits.fits
  const stateClass = on ? 'is-on' : blocked ? 'is-blocked' : 'is-off'
  return (
    <button className={`tile ${stateClass}`} onClick={onTap} aria-pressed={on}>
      <span className="tile__lever" aria-hidden="true">
        <span className="tile__handle" />
      </span>
      <span className="tile__main">
        <span className="tile__name">
          <ApplianceIcon name={a.icon} size={18} />
          {a.name}
        </span>
        <span className="tile__amps">
          <bdi dir="ltr">
            {formatAmps(ampsOf(a.watts, volts))} A <small>{formatWatts(a.watts)}</small>
          </bdi>
        </span>
        <span className="tile__state">
          {on && (
            <>
              <strong>{t('tile.on')}</strong>
              {a.on_by_name ? ` · ${a.on_by_name}` : ''}
              {left !== null ? ` · ${t('tile.left', { n: left })}` : ''}
            </>
          )}
          {blocked && fits.limitW !== null && t('tile.wouldTrip', { amps: formatAmps(ampsOf(fits.overByW, volts)) })}
          {!on && !blocked && t('tile.fits')}
          {pending && <em> · {t('tile.pending')}</em>}
        </span>
      </span>
    </button>
  )
}

interface TurnOnProps {
  board: Board
  source: Source | null
  appliance: Appliance
  volts: number
  onClose: () => void
}

function TurnOnSheet({ board, source, appliance, volts, onClose }: TurnOnProps) {
  const t = useT()
  const state = useStore()
  const now = serverNow()
  const check = checkTurnOn(board.appliances, source, appliance, now)
  const [minutes, setMinutes] = useState<number | null>(appliance.default_minutes)
  const [busy, setBusy] = useState(false)
  // Set when the home said no although this device thought there was room.
  const [refusal, setRefusal] = useState<TurnOnResult | null>(null)

  const go = async (force: boolean) => {
    setBusy(true)
    try {
      const result = await turnOn(appliance, minutes, force)
      if (result.ok) {
        notify('success', minutes ? t('toast.onFor', { name: appliance.name, n: minutes }) : t('toast.on', { name: appliance.name }))
        onClose()
      } else {
        setRefusal(result)
      }
    } catch {
      // turnOn already showed what went wrong.
    } finally {
      setBusy(false)
    }
  }

  const blocked = !check.fits || refusal !== null
  const limitW = refusal?.limit_w ?? check.limitW
  const afterW = refusal ? refusal.load_w + refusal.watts : check.afterW
  const suggestions = blocked ? suggestOff(board.appliances, source, appliance, now) : []
  const durations = [...new Set([...(appliance.default_minutes ? [appliance.default_minutes] : []), ...DURATIONS])].sort((a, b) => a - b)

  if (blocked) {
    return (
      <Sheet title={t('blocked.title', { name: appliance.name })} onClose={onClose} tone="danger">
        <p className="sheet__lead">
          {limitW !== null && t('blocked.body', { after: formatAmps(ampsOf(afterW, volts)), limit: formatAmps(ampsOf(limitW, volts)) })}
        </p>
        {suggestions.length > 0 ? (
          <>
            <p className="sheet__label">{t('blocked.suggest')}</p>
            <ul className="suggestions">
              {suggestions.map((s) => (
                <li key={s.id}>
                  <button
                    className="button button--ghost"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true)
                      await turnOff(s)
                      setRefusal(null)
                      setBusy(false)
                    }}
                  >
                    <ApplianceIcon name={s.icon} size={18} />
                    {t('blocked.switchOff', { name: s.name, amps: formatAmps(ampsOf(s.watts, volts)) })}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="sheet__note">{t('blocked.none')}</p>
        )}
        {!state.online && state.homeId && <p className="sheet__note">{t('blocked.offline')}</p>}
        <div className="sheet__actions">
          <button className="button" onClick={onClose}>
            {t('blocked.wait')}
          </button>
          <button className="button button--danger-ghost" disabled={busy} onClick={() => void go(true)}>
            {t('blocked.force')}
          </button>
        </div>
        <p className="sheet__hint">{t('blocked.forceHint')}</p>
      </Sheet>
    )
  }

  return (
    <Sheet title={t('turnon.title', { name: appliance.name })} onClose={onClose}>
      <p className="sheet__lead">
        {check.limitW !== null
          ? t('turnon.fits', { after: formatAmps(ampsOf(check.afterW, volts)), limit: formatAmps(ampsOf(check.limitW, volts)) })
          : t('turnon.noLimit')}
      </p>
      <p className="sheet__label">
        <Clock size={15} aria-hidden="true" /> {t('turnon.for')}
      </p>
      <div className="chips" role="group" aria-label={t('turnon.for')}>
        {durations.map((d) => (
          <button key={d} className={`chip ${minutes === d ? 'is-active' : ''}`} aria-pressed={minutes === d} onClick={() => setMinutes(d)}>
            {d < 60 ? t('turnon.min', { n: d }) : t('turnon.hours', { n: d / 60 })}
          </button>
        ))}
        <button className={`chip ${minutes === null ? 'is-active' : ''}`} aria-pressed={minutes === null} onClick={() => setMinutes(null)}>
          {t('turnon.untilOff')}
        </button>
      </div>
      <p className="sheet__hint">{t('turnon.timerHint')}</p>
      <div className="sheet__actions">
        <button className="button button--primary" disabled={busy} onClick={() => void go(false)}>
          {t('turnon.go')}
        </button>
      </div>
    </Sheet>
  )
}
