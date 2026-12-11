import { useEffect, useRef, useState } from 'react'
import { api, session } from '../lib/api.js'
import { Icon } from '../components/Shared.jsx'
import { Button } from './ui.jsx'

const INPUT =
  'w-full rounded-md bg-dark-surface-container-low border border-dark-outline-variant text-dark-on-surface placeholder:text-dark-on-surface-variant/60 px-3 py-2.5 font-body text-body-md focus:border-dark-primary focus:ring-dark-primary'

export default function AuthDialog({ open, initialMode = 'login', onClose, onSignedIn }) {
  const dialogRef = useRef(null)
  const [mode, setMode] = useState(initialMode)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const d = dialogRef.current
    if (open && !d.open) {
      setMode(initialMode)
      setError('')
      d.showModal()
    } else if (!open && d.open) d.close()
  }, [open, initialMode])

  async function submit(e) {
    e.preventDefault()
    const formEl = e.currentTarget
    const form = new FormData(formEl)
    const email = String(form.get('email')).trim().toLowerCase()
    const password = String(form.get('password'))
    const name = String(form.get('name') || '').trim()
    if (mode === 'signup' && name.length < 2) return setError('Please enter your full name.')
    if (mode === 'signup' && password.length < 8) return setError('Password must be at least 8 characters.')

    setBusy(true)
    setError('')
    try {
      const result = mode === 'login' ? await api.login(email, password) : await api.signup(name, email, password)
      session.save(result.token, result.user)
      formEl.reset()
      onSignedIn(result.user)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const tab = (m, label) => (
    <button
      type="button"
      onClick={() => {
        setMode(m)
        setError('')
      }}
      className={`flex-1 rounded-full py-2 font-label text-label-lg transition-colors ${
        mode === m ? 'bg-dark-primary text-dark-on-primary' : 'text-dark-on-surface-variant hover:text-dark-on-surface'
      }`}
    >
      {label}
    </button>
  )

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => e.target === dialogRef.current && onClose()}
      className="m-auto w-[min(92vw,420px)] rounded-xl bg-dark-surface-container border border-dark-outline-variant p-0 text-dark-on-surface backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    >
      <form onSubmit={submit} className="flex flex-col gap-4 p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-headline text-headline-md">{mode === 'login' ? 'Welcome back' : 'Create an operator account'}</h2>
            <p className="font-body text-body-md text-dark-on-surface-variant mt-1">
              Sign in to save your Chandigarh signal plan to your account.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-dark-on-surface-variant hover:text-dark-on-surface">
            <Icon name="close" />
          </button>
        </div>

        <div className="flex gap-1 rounded-full bg-dark-surface-container-low p-1 border border-dark-outline-variant/50">
          {tab('login', 'Log in')}
          {tab('signup', 'Sign up')}
        </div>

        {mode === 'signup' && (
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm uppercase text-dark-on-surface-variant">Full name</span>
            <input name="name" autoComplete="name" required className={INPUT} placeholder="Traffic operator" />
          </label>
        )}
        <label className="flex flex-col gap-1.5">
          <span className="font-label text-label-sm uppercase text-dark-on-surface-variant">Email</span>
          <input name="email" type="email" autoComplete="email" required className={INPUT} placeholder="you@city.gov" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-label text-label-sm uppercase text-dark-on-surface-variant">Password</span>
          <input
            name="password"
            type="password"
            required
            minLength={mode === 'signup' ? 8 : undefined}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            className={INPUT}
            placeholder={mode === 'signup' ? 'At least 8 characters' : '••••••••'}
          />
        </label>

        {error && (
          <p role="alert" className="rounded-md bg-dark-error-container/40 border border-dark-error/30 px-3 py-2 text-[13px] text-dark-on-error-container">
            {error}
          </p>
        )}

        <Button type="submit" variant="primary" disabled={busy} icon={busy ? 'progress_activity' : 'login'}>
          {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
        </Button>
      </form>
    </dialog>
  )
}
