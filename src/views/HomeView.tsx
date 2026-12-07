import { Copy, LogOut, Pencil, Plus, Share2, Trash2, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Sheet } from '../components/Sheet'
import { formatAmps, formatWatts, limitWatts, ltr } from '../lib/budget'
import { LANGUAGES, setLanguage, useLanguage, useT } from '../lib/i18n'
import {
  addSource,
  deleteHome,
  deleteSource,
  leaveHome,
  notify,
  renameHome,
  renameMe,
  resetGuestBoard,
  selectHome,
  signOut,
  updateSource,
  useStore,
  type SourceInput,
} from '../lib/store'
import type { Board, Source, SourceKind } from '../lib/types'

interface Props {
  board: Board
  onAuth: () => void
  onJoin: () => void
  onShare: () => void
  /** There is a board kept on this device besides the shared homes. */
  hasDeviceBoard: boolean
}

function formatCode(code: string): string {
  return code.length === 10 ? `${code.slice(0, 5)}-${code.slice(5)}` : code
}

export function HomeView({ board, onAuth, onJoin, onShare, hasDeviceBoard }: Props) {
  const t = useT()
  const state = useStore()
  const language = useLanguage()
  const [editingSource, setEditingSource] = useState<Source | 'new' | null>(null)
  const [renaming, setRenaming] = useState<'home' | 'me' | null>(null)
  const [confirm, setConfirm] = useState<'leave' | 'delete' | 'reset' | null>(null)
  const shared = Boolean(state.user && state.homeId)
  const showBoards = Boolean(state.user && state.homes.length > 0)
  const me = board.members.find((m) => m.user_id === state.user?.id)
  const inviteLink = board.home.join_code ? `${location.origin}/?join=${board.home.join_code}` : ''

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text)
      notify('success', done)
    } catch {
      notify('info', text)
    }
  }

  return (
    <div className="page">
      <header className="page__head">
        <h1>{board.home.name}</h1>
        <button className="icon-button" onClick={() => setRenaming('home')} aria-label={t('home.rename')}>
          <Pencil size={18} aria-hidden="true" />
        </button>
      </header>

      <section className="panel">
        <div className="panel__head">
          <h2>{t('home.sources')}</h2>
          <button className="button button--ghost" onClick={() => setEditingSource('new')}>
            <Plus size={18} aria-hidden="true" /> {t('common.add')}
          </button>
        </div>
        <p className="muted">{t('home.sourcesHint')}</p>
        <ul className="rows">
          {board.sources.map((s) => (
            <li key={s.id} className="row">
              <span className="row__main">
                <strong>{s.label}</strong>
                <span>
                  {ltr(`${formatAmps(s.limit_amps)} A · ${s.volts} V · ${formatWatts(limitWatts(s) ?? 0)}`)}
                  {s.id === board.home.active_source_id ? ` · ${t('home.activeNow')}` : ''}
                </span>
              </span>
              <button className="icon-button" onClick={() => setEditingSource(s)} aria-label={t('home.editSource', { name: s.label })}>
                <Pencil size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2>{t('home.household')}</h2>
        {shared ? (
          <>
            <p className="muted">{t('home.inviteHint')}</p>
            <div className="invite">
              <span className="invite__code" aria-label={t('home.code')}>
                {formatCode(board.home.join_code ?? '')}
              </span>
              <button className="button button--ghost" onClick={() => void copy(inviteLink, t('home.linkCopied'))}>
                <Copy size={18} aria-hidden="true" /> {t('home.copyLink')}
              </button>
            </div>
            <ul className="rows">
              {board.members.map((m) => (
                <li key={m.user_id} className="row">
                  <span className="row__main">
                    <strong>{m.name}</strong>
                    {m.user_id === state.user?.id && <span>{t('home.you')}</span>}
                  </span>
                  {m.user_id === state.user?.id && (
                    <button className="icon-button" onClick={() => setRenaming('me')} aria-label={t('home.renameMe')}>
                      <Pencil size={18} aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <div className="stack">
              <button className="button button--ghost" onClick={() => setConfirm('leave')}>
                {t('home.leave')}
              </button>
              <button className="button button--danger-ghost" onClick={() => setConfirm('delete')}>
                <Trash2 size={18} aria-hidden="true" /> {t('home.delete')}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="muted">{t('home.deviceOnly')}</p>
            <div className="stack">
              {state.configured && (
                <button className="button button--primary" onClick={state.user ? onShare : onAuth}>
                  <Share2 size={18} aria-hidden="true" /> {t('home.share')}
                </button>
              )}
              {state.configured && !showBoards && (
                <button className="button button--ghost" onClick={onJoin}>
                  <UserPlus size={18} aria-hidden="true" /> {t('setup.join')}
                </button>
              )}
              <button className="button button--danger-ghost" onClick={() => setConfirm('reset')}>
                {t('home.reset')}
              </button>
            </div>
          </>
        )}
      </section>

      {showBoards && (
        <section className="panel">
          <h2>{t('home.switch')}</h2>
          <ul className="rows">
            {state.homes.map((h) => (
              <li key={h.id} className="row">
                <span className="row__main">
                  <strong>{h.name}</strong>
                  <span>{t('home.sharedHome')}</span>
                </span>
                {h.id === state.homeId ? (
                  <span className="tag">{t('home.open')}</span>
                ) : (
                  <button className="button button--ghost" onClick={() => void selectHome(h.id)}>
                    {t('home.openIt')}
                  </button>
                )}
              </li>
            ))}
            {hasDeviceBoard && (
              <li className="row">
                <span className="row__main">
                  <strong>{t('home.deviceBoard')}</strong>
                  <span>{t('status.device')}</span>
                </span>
                {state.homeId === null ? (
                  <span className="tag">{t('home.open')}</span>
                ) : (
                  <button className="button button--ghost" onClick={() => void selectHome(null)}>
                    {t('home.openIt')}
                  </button>
                )}
              </li>
            )}
          </ul>
          <button className="button button--ghost" onClick={onJoin}>
            <UserPlus size={18} aria-hidden="true" /> {t('setup.join')}
          </button>
        </section>
      )}

      <section className="panel">
        <h2>{t('home.account')}</h2>
        {state.user ? (
          <div className="row">
            <span className="row__main">
              <strong>{state.user.name || state.user.email}</strong>
              <span>{state.user.email}</span>
            </span>
            <button className="button button--ghost" onClick={() => void signOut()}>
              <LogOut size={18} aria-hidden="true" /> {t('home.signOut')}
            </button>
          </div>
        ) : state.configured ? (
          <button className="button button--ghost" onClick={onAuth}>
            {t('auth.signInOrCreate')}
          </button>
        ) : (
          <p className="muted">{t('home.noBackend')}</p>
        )}
        <div className="language" role="group" aria-label={t('home.language')}>
          {LANGUAGES.map((l) => (
            <button key={l.code} className={`chip ${language === l.code ? 'is-active' : ''}`} aria-pressed={language === l.code} onClick={() => setLanguage(l.code)}>
              {l.label}
            </button>
          ))}
        </div>
      </section>

      <section className="panel about">
        <h2>{t('about.title')}</h2>
        <p>{t('about.one')}</p>
        <p>{t('about.two')}</p>
        <p>{t('about.three')}</p>
      </section>

      {editingSource && <SourceSheet source={editingSource === 'new' ? null : editingSource} board={board} onClose={() => setEditingSource(null)} />}

      {renaming && (
        <RenameSheet
          title={renaming === 'home' ? t('home.rename') : t('home.renameMe')}
          initial={renaming === 'home' ? board.home.name : (me?.name ?? '')}
          max={renaming === 'home' ? 60 : 40}
          onSave={(value) => (renaming === 'home' ? renameHome(value) : renameMe(value))}
          onClose={() => setRenaming(null)}
        />
      )}

      {confirm && (
        <Sheet title={t(`confirm.${confirm}.title`)} onClose={() => setConfirm(null)} tone="danger">
          <p className="sheet__lead">{t(`confirm.${confirm}.body`)}</p>
          <div className="sheet__actions">
            <button className="button" onClick={() => setConfirm(null)}>
              {t('common.cancel')}
            </button>
            <button
              className="button button--danger"
              onClick={async () => {
                if (confirm === 'leave') await leaveHome()
                if (confirm === 'delete') await deleteHome()
                if (confirm === 'reset') resetGuestBoard()
                setConfirm(null)
              }}
            >
              {t(`confirm.${confirm}.go`)}
            </button>
          </div>
        </Sheet>
      )}
    </div>
  )
}

function RenameSheet({ title, initial, max, onSave, onClose }: { title: string; initial: string; max: number; onSave: (v: string) => Promise<boolean>; onClose: () => void }) {
  const t = useT()
  const [value, setValue] = useState(initial)
  const [busy, setBusy] = useState(false)
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        className="fields"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!value.trim()) return
          setBusy(true)
          const ok = await onSave(value.trim())
          setBusy(false)
          if (ok) onClose()
        }}
      >
        <label>
          {t('field.name')}
          <input value={value} maxLength={max} onChange={(e) => setValue(e.target.value)} />
        </label>
        <div className="sheet__actions">
          <button type="submit" className="button button--primary" disabled={busy}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Sheet>
  )
}

const KINDS: SourceKind[] = ['generator', 'grid', 'solar', 'other']

function SourceSheet({ source, board, onClose }: { source: Source | null; board: Board; onClose: () => void }) {
  const t = useT()
  const [label, setLabel] = useState(source?.label ?? '')
  const [kind, setKind] = useState<SourceKind>(source?.kind ?? 'generator')
  const [amps, setAmps] = useState(source ? String(source.limit_amps) : '')
  const [volts, setVolts] = useState(String(source?.volts ?? board.sources[0]?.volts ?? 220))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    const a = Number(amps.replace(',', '.'))
    const v = Math.round(Number(volts))
    if (!label.trim()) return setError(t('form.needName'))
    if (!(a > 0 && a <= 400) || !(v >= 90 && v <= 260)) return setError(t('setup.badLimit'))
    const input: SourceInput = { label: label.trim().slice(0, 40), kind, limit_amps: Math.round(a * 100) / 100, volts: v }
    setBusy(true)
    const ok = source ? await updateSource(source.id, input) : await addSource(input)
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <Sheet title={source ? t('home.editSourceTitle') : t('home.addSourceTitle')} onClose={onClose}>
      <div className="fields">
        <label>
          {t('field.sourceLabel')}
          <input value={label} maxLength={40} placeholder={t('home.sourcePlaceholder')} onChange={(e) => setLabel(e.target.value)} />
        </label>
        <div className="chips" role="radiogroup" aria-label={t('field.kind')}>
          {KINDS.map((k) => (
            <button key={k} role="radio" aria-checked={kind === k} className={`chip ${kind === k ? 'is-active' : ''}`} onClick={() => setKind(k)}>
              {t(`kind.${k}`)}
            </button>
          ))}
        </div>
        <div className="fields fields--row">
          <label>
            {t('field.amps')}
            <input inputMode="decimal" value={amps} onChange={(e) => setAmps(e.target.value)} />
          </label>
          <label>
            {t('field.volts')}
            <input inputMode="numeric" value={volts} onChange={(e) => setVolts(e.target.value)} />
          </label>
        </div>
        <p className="muted small">{t('home.kwHint')}</p>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="sheet__actions">
        {source && (
          <button
            className="button button--danger-ghost"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              const ok = await deleteSource(source.id)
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
