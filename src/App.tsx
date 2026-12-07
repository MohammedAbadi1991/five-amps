import { CloudOff, Gauge as GaugeIcon, History, House, Pause, Plug, Smartphone, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { formatTime, useT } from './lib/i18n'
import { pendingJoinCode, rememberJoinCode } from './lib/invite'
import { clearNotice, hasGuestBoard, init, useStore } from './lib/store'
import { AppliancesView } from './views/AppliancesView'
import { BoardView } from './views/BoardView'
import { AuthSheet, JoinSheet, ShareSheet } from './views/Dialogs'
import { HistoryView } from './views/HistoryView'
import { HomeView } from './views/HomeView'
import { SetupView } from './views/SetupView'

type Tab = 'board' | 'appliances' | 'history' | 'home'
type Dialog = null | { kind: 'auth'; then: 'join' | 'share' | null } | { kind: 'join' } | { kind: 'share' }

rememberJoinCode()

export default function App() {
  const t = useT()
  const state = useStore()
  const [tab, setTab] = useState<Tab>('board')
  const [dialog, setDialog] = useState<Dialog>(null)
  const [update, setUpdate] = useState(false)

  // A new tab starts at its top, not where the last one was scrolled to.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab])

  useEffect(() => {
    void init()
    const onUpdate = () => setUpdate(true)
    window.addEventListener('fiveamps:update', onUpdate)
    return () => window.removeEventListener('fiveamps:update', onUpdate)
  }, [])

  // A visitor who came through an invite link goes straight to joining.
  useEffect(() => {
    if (!state.ready || !state.configured || !pendingJoinCode()) return
    // Opening the dialog here is the point: it reacts to the session check finishing.
    // oxlint-disable-next-line react/set-state-in-effect
    setDialog(state.user ? { kind: 'join' } : { kind: 'auth', then: 'join' })
    // Only once, when the first check of the session is done.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ready])

  const askJoin = () => setDialog(state.user ? { kind: 'join' } : { kind: 'auth', then: 'join' })
  const askShare = () => setDialog(state.user ? { kind: 'share' } : { kind: 'auth', then: 'share' })

  const board = state.board
  const shared = Boolean(state.user && state.homeId)

  let status: { icon: React.ReactNode; text: string; tone: 'plain' | 'live' | 'offline' }
  if (!shared) {
    status = { icon: <Smartphone size={14} aria-hidden="true" />, text: t('status.device'), tone: 'plain' }
  } else if (!state.online) {
    status = {
      icon: <CloudOff size={14} aria-hidden="true" />,
      text: state.syncedAt ? t('status.offline', { time: formatTime(new Date(state.syncedAt).toISOString()) }) : t('status.offlineNoCopy'),
      tone: 'offline',
    }
  } else if (state.paused) {
    status = { icon: <Pause size={14} aria-hidden="true" />, text: t('status.paused'), tone: 'offline' }
  } else {
    status = { icon: <Users size={14} aria-hidden="true" />, text: t('status.live'), tone: 'live' }
  }
  const waiting = state.pending.length

  return (
    <div className="app">
      {!state.ready ? (
        <main className="loading" aria-busy="true">
          <p className="eyebrow">{t('app.name')}</p>
          <p>{t('app.loading')}</p>
        </main>
      ) : !board ? (
        <main>
          <SetupView onJoin={askJoin} />
        </main>
      ) : (
        <>
          <header className="topbar">
            <div className="topbar__title">
              <span className="eyebrow">{t('app.name')}</span>
              <strong>{board.home.name}</strong>
            </div>
            <div className={`status status--${status.tone}`} role="status">
              {status.icon}
              <span>{status.text}</span>
              {waiting > 0 && <span className="status__pending">{t('status.pending', { n: waiting })}</span>}
            </div>
          </header>
          <main>
            {tab === 'board' && <BoardView board={board} />}
            {tab === 'appliances' && <AppliancesView board={board} />}
            {tab === 'history' && <HistoryView board={board} />}
            {tab === 'home' && <HomeView board={board} onAuth={askShare} onJoin={askJoin} onShare={askShare} hasDeviceBoard={hasGuestBoard()} />}
          </main>
          <nav className="tabbar" aria-label={t('app.name')}>
            <TabButton active={tab === 'board'} onClick={() => setTab('board')} label={t('nav.board')} icon={<GaugeIcon size={22} aria-hidden="true" />} />
            <TabButton active={tab === 'appliances'} onClick={() => setTab('appliances')} label={t('nav.appliances')} icon={<Plug size={22} aria-hidden="true" />} />
            <TabButton active={tab === 'history'} onClick={() => setTab('history')} label={t('nav.history')} icon={<History size={22} aria-hidden="true" />} />
            <TabButton active={tab === 'home'} onClick={() => setTab('home')} label={t('nav.home')} icon={<House size={22} aria-hidden="true" />} />
          </nav>
        </>
      )}

      {dialog?.kind === 'auth' && (
        <AuthSheet
          reason={dialog.then === 'join' ? t('auth.toJoin') : dialog.then === 'share' ? t('auth.toShare') : undefined}
          onClose={() => setDialog(null)}
          onDone={() => setDialog(dialog.then === 'join' ? { kind: 'join' } : dialog.then === 'share' && hasGuestBoard() ? { kind: 'share' } : null)}
        />
      )}
      {dialog?.kind === 'join' && <JoinSheet onClose={() => setDialog(null)} />}
      {dialog?.kind === 'share' && (
        <ShareSheet
          onClose={() => {
            setDialog(null)
            setTab('home')
          }}
        />
      )}

      {state.notice && (
        <div className={`toast toast--${state.notice.kind}`} role={state.notice.kind === 'error' ? 'alert' : 'status'} onClick={clearNotice}>
          {state.notice.text}
        </div>
      )}
      {update && (
        <div className="toast toast--info toast--action" role="status">
          {t('notice.update')}
          <button className="button button--ghost" onClick={() => location.reload()}>
            {t('notice.reload')}
          </button>
        </div>
      )}
    </div>
  )
}

function TabButton({ active, onClick, label, icon }: { active: boolean; onClick: () => void; label: string; icon: React.ReactNode }) {
  return (
    <button className={`tabbar__item ${active ? 'is-active' : ''}`} aria-current={active ? 'page' : undefined} onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  )
}
