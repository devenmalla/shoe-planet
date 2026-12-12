import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

export type AdminState =
  | { status: 'loading' }
  | { status: 'out' }
  | { status: 'denied'; email: string }
  | { status: 'enroll'; email: string }
  | { status: 'verify'; email: string; factorId: string }
  | { status: 'in'; session: Session }

export function useAdmin(): AdminState {
  const [state, setState] = useState<AdminState>({ status: 'loading' })

  useEffect(() => {
    let active = true
    const set = (s: AdminState) => {
      if (active) setState(s)
    }

    async function check(session: Session | null) {
      if (!session) return set({ status: 'out' })
      const email = session.user.email ?? ''

      const member = await supabase.rpc('is_admin_member')
      if (member.error || member.data !== true) return set({ status: 'denied', email })

      const aal = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (aal.data?.currentLevel === 'aal2') return set({ status: 'in', session })

      const factors = await supabase.auth.mfa.listFactors()
      const totp = factors.data?.totp?.[0]
      if (totp) return set({ status: 'verify', email, factorId: totp.id })
      return set({ status: 'enroll', email })
    }

    supabase.auth.getSession().then(({ data }) => check(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      // Deferred: calling Supabase inside this callback directly can deadlock.
      setTimeout(() => check(session), 0)
    })

    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

  return state
}