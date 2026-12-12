import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { supabase } from '../../lib/supabase'
import { useAdmin } from '../../lib/useAdmin'
import { inputClass, primaryBtn } from '../../lib/ui'
import Field from '../../components/Field'
import { MfaEnroll, MfaVerify } from './MfaScreen'

export default function AdminLogin() {
  const admin = useAdmin()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (admin.status === 'in') return <Navigate to="/admin" replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) setError('Email or password is incorrect.')
  }

  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-2xl font-extrabold tracking-tight">Shop admin</h1>

      {admin.status === 'loading' && <p className="mt-6 text-muted">Loading…</p>}

      {admin.status === 'denied' && (
        <div className="mt-6">
          <p role="alert" className="text-accent">
            {admin.email} is signed in, but this account isn’t an admin.
          </p>
          <button
            type="button"
            onClick={() => supabase.auth.signOut()}
            className="mt-4 underline underline-offset-4"
          >
            Sign out
          </button>
        </div>
      )}

      {admin.status === 'enroll' && <MfaEnroll />}
      {admin.status === 'verify' && <MfaVerify factorId={admin.factorId} />}

      {admin.status === 'out' && (
        <form onSubmit={submit} className="mt-6 space-y-5">
          <Field label="Email" htmlFor="email">
            <input
              id="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Password" htmlFor="password">
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
          </Field>
          {error && (
            <p role="alert" className="text-accent">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy} className={primaryBtn}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      )}
    </main>
  )
}