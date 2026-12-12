import { Link, Navigate, Outlet } from 'react-router'
import { supabase } from '../../lib/supabase'
import { useAdmin } from '../../lib/useAdmin'

export default function AdminLayout() {
  const admin = useAdmin()

  if (admin.status === 'loading') return <p className="p-6 text-muted">Loading…</p>
  if (admin.status === 'out') return <Navigate to="/admin/login" replace />
  if (admin.status === 'denied') {
    return (
      <main className="mx-auto max-w-sm px-4 py-16">
        <p role="alert" className="text-accent">
          {admin.email} isn’t an admin account.
        </p>
        <button
          type="button"
          onClick={() => supabase.auth.signOut()}
          className="mt-4 underline underline-offset-4"
        >
          Sign out
        </button>
      </main>
    )
  }

  const email = admin.session.user.email ?? ''

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/admin" className="font-extrabold uppercase tracking-tight">
            Shoe Planet <span className="font-mono text-xs font-normal normal-case text-muted">admin</span>
          </Link>
          <div className="flex items-center gap-4 text-sm">
            <span className="hidden text-muted sm:inline">{email}</span>
            <button
              type="button"
              onClick={() => supabase.auth.signOut()}
              className="underline underline-offset-4 hover:text-accent"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet context={{ email }} />
      </main>
    </div>
  )
}