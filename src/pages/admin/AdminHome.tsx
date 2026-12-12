import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router'
import { supabase } from '../../lib/supabase'

export default function AdminHome() {
  const { email } = useOutletContext<{ email: string }>()
  const [newCount, setNewCount] = useState<number | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'new')
      .then(({ count, error }) => {
        if (error) setError('Could not load orders.')
        else setNewCount(count ?? 0)
      })
  }, [])

  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight">Dashboard</h1>
      <p className="mt-1 text-muted">Signed in as {email}</p>
      {error ? (
        <p role="alert" className="mt-6 text-accent">{error}</p>
      ) : (
        <p className="mt-6 font-mono text-lg">New orders: {newCount ?? '…'}</p>
      )}
    </>
  )
}