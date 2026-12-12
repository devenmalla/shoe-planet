import { useEffect, useRef, useState, type FormEvent } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { supabase } from '../../lib/supabase'
import { inputClass, primaryBtn } from '../../lib/ui'
import Field from '../../components/Field'

function SignOut() {
  return (
    <button
      type="button"
      onClick={() => supabase.auth.signOut()}
      className="mt-6 text-sm underline underline-offset-4"
    >
      Sign out
    </button>
  )
}

function CodeForm({ factorId, button }: { factorId: string; button: string }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code })
    setBusy(false)
    if (error) setError('That code didn’t work. Wait for the next code and try again.')
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-4">
      <Field label="6-digit code" htmlFor="code">
        <input
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          className={`${inputClass} font-mono tracking-widest`}
        />
      </Field>
      {error && (
        <p role="alert" className="text-accent">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy || code.length !== 6} className={primaryBtn}>
        {busy ? 'Checking…' : button}
      </button>
    </form>
  )
}

export function MfaVerify({ factorId }: { factorId: string }) {
  return (
    <>
      <p className="mt-4 text-muted">
        Open your authenticator app and enter the current code for Shoe Planet.
      </p>
      <CodeForm factorId={factorId} button="Sign in" />
      <SignOut />
    </>
  )
}

export function MfaEnroll() {
  const [factor, setFactor] = useState<{ id: string; uri: string; secret: string } | null>(null)
  const [error, setError] = useState('')
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    ;(async () => {
      // Remove any half-finished setup from an earlier attempt
      const list = await supabase.auth.mfa.listFactors()
      for (const f of list.data?.all ?? []) {
        if (f.factor_type === 'totp' && f.status === 'unverified') {
          await supabase.auth.mfa.unenroll({ factorId: f.id })
        }
      }
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: `Shoe Planet ${new Date().toISOString()}`,
      })
      if (error || !data) setError('Could not start two-factor setup. Refresh and try again.')
      else setFactor({ id: data.id, uri: data.totp.uri, secret: data.totp.secret })
    })()
  }, [])

  return (
    <>
      <h2 className="mt-4 text-lg font-semibold">Set up two-factor sign-in</h2>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
        <li>Install an authenticator app on your phone (Google Authenticator or Microsoft Authenticator).</li>
        <li>In the app, add an account and scan this code.</li>
        <li>Type the 6-digit code the app shows.</li>
      </ol>

      {error && (
        <p role="alert" className="mt-4 text-accent">
          {error}
        </p>
      )}
      {!factor && !error && <p className="mt-4 text-muted">Preparing…</p>}
      {factor && (
        <>
          <div className="mt-4 inline-block bg-white p-3">
            <QRCodeSVG value={factor.uri} size={176} />
          </div>
          <p className="mt-3 text-sm text-muted">
            Can’t scan? Enter this key by hand, and save it in a password manager as a backup. If
            you lose your phone, this key is how you get back in.
          </p>
          <p className="mt-1 break-all font-mono text-sm">{factor.secret}</p>
          <CodeForm factorId={factor.id} button="Turn on two-factor" />
        </>
      )}
      <SignOut />
    </>
  )
}