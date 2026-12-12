import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

export type AdminState =
  | { status: 'loading' }
  | { status: 'out' }
  | { status: 'denied'; email: string }
  | { status: 'in'; session: Session }

export function useAdmin(): AdminState {
  const [state, setState] = useState<AdminState>({ status: 'loading' })

  useEffect(() => {
    let active = true

    async function check(session: Session | null) {
      if (!session) {
        if (active) setState({ status: 'out' })
        return
      }
      const { data, error } = await supabase.rpc('is_admin')
      if (!active) return
      if (error || data !== true) setState({ status: 'denied', email: session.user.email ?? '' })
      else setState({ status: 'in', session })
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