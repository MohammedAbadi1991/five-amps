import { useState } from 'react'
import { Sheet } from '../components/Sheet'
import { useT } from '../lib/i18n'
import { forgetJoinCode, pendingJoinCode } from '../lib/invite'
import { joinHome, notify, shareGuestBoard, signIn, signUp, useStore } from '../lib/store'

export function AuthSheet({ onClose, onDone, reason }: { onClose: () => void; onDone: () => void; reason?: string }) {
  const t = useT()
  const [mode, setMode] = useState<'signUp' | 'signIn'>('signUp')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (mode === 'signUp' && !name.trim()) return setError(t('auth.needName'))
    if (!email.trim() || !password) return setError(t('auth.needBoth'))
    if (mode === 'signUp' && password.length < 8) return setError(t('auth.short'))
    setBusy(true)
    setError(null)
    const message = mode === 'signUp' ? await signUp(name.trim(), email.trim(), password) : await signIn(email.trim(), password)
    setBusy(false)
    if (message) setError(message)
    else onDone()
  }

  return (
    <Sheet title={mode === 'signUp' ? t('auth.createTitle') : t('auth.signInTitle')} onClose={onClose}>
      {reason && <p className="sheet__lead">{reason}</p>}
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={mode === 'signUp'} className={mode === 'signUp' ? 'is-active' : ''} onClick={() => setMode('signUp')}>
          {t('auth.create')}
        </button>
        <button role="tab" aria-selected={mode === 'signIn'} className={mode === 'signIn' ? 'is-active' : ''} onClick={() => setMode('signIn')}>
          {t('auth.signIn')}
        </button>
      </div>
      <form className="fields" onSubmit={(e) => void submit(e)}>
        {mode === 'signUp' && (
          <label>
            {t('auth.name')}
            <input value={name} autoComplete="given-name" maxLength={40} onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <label>
          {t('auth.email')}
          <input type="email" value={email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          {t('auth.password')}
          <input type="password" value={password} autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {mode === 'signUp' && <p className="muted small">{t('auth.passwordHint')}</p>}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="sheet__actions">
          <button type="submit" className="button button--primary" disabled={busy}>
            {mode === 'signUp' ? t('auth.create') : t('auth.signIn')}
          </button>
        </div>
      </form>
      <p className="muted small">{t('auth.privacy')}</p>
    </Sheet>
  )
}

export function JoinSheet({ onClose }: { onClose: () => void }) {
  const t = useT()
  const state = useStore()
  const [code, setCode] = useState(pendingJoinCode())
  const [name, setName] = useState(state.user?.name ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!code.trim() || !name.trim()) return setError(t('join.needBoth'))
    setBusy(true)
    setError(null)
    const message = await joinHome(code.trim(), name.trim())
    setBusy(false)
    if (message) return setError(message)
    forgetJoinCode()
    notify('success', t('join.done'))
    onClose()
  }

  return (
    <Sheet
      title={t('join.title')}
      onClose={() => {
        forgetJoinCode()
        onClose()
      }}
    >
      <p className="sheet__lead">{t('join.lead')}</p>
      <form className="fields" onSubmit={(e) => void submit(e)}>
        <label>
          {t('join.code')}
          <input value={code} autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={(e) => setCode(e.target.value)} />
        </label>
        <label>
          {t('join.name')}
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="sheet__actions">
          <button type="submit" className="button button--primary" disabled={busy}>
            {t('join.go')}
          </button>
        </div>
      </form>
    </Sheet>
  )
}

export function ShareSheet({ onClose }: { onClose: () => void }) {
  const t = useT()
  const state = useStore()
  const [name, setName] = useState(state.user?.name ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError(t('auth.needName'))
    setBusy(true)
    setError(null)
    const message = await shareGuestBoard(name.trim())
    setBusy(false)
    if (message) return setError(message)
    notify('success', t('share.done'))
    onClose()
  }

  return (
    <Sheet title={t('share.title')} onClose={onClose}>
      <p className="sheet__lead">{t('share.lead')}</p>
      <form className="fields" onSubmit={(e) => void submit(e)}>
        <label>
          {t('join.name')}
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="sheet__actions">
          <button type="submit" className="button button--primary" disabled={busy}>
            {t('share.go')}
          </button>
        </div>
      </form>
    </Sheet>
  )
}
