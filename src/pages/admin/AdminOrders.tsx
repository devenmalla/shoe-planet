import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { inr } from '../../lib/format'

type Status = 'new' | 'confirmed' | 'paid' | 'delivered' | 'cancelled' | 'expired'

type Order = {
  id: string
  order_no: string
  customer_name: string
  phone: string
  address: string
  area: string
  payment_method: 'UPI' | 'COD'
  notes: string | null
  total_inr: number
  status: Status
  created_at: string
  order_items: { product_name: string; size: number; qty: number; unit_price_inr: number }[]
}

const COLUMNS =
  'id,order_no,customer_name,phone,address,area,payment_method,notes,total_inr,status,created_at,order_items(product_name,size,qty,unit_price_inr)'

const GROUPS = {
  open: ['new', 'confirmed', 'paid'],
  done: ['delivered'],
  closed: ['cancelled', 'expired'],
} as const
type Group = keyof typeof GROUPS
const LABELS: Record<Group, string> = { open: 'Open', done: 'Delivered', closed: 'Cancelled' }

type Action = { label: string; to: Status; danger?: boolean }

function actionsFor(o: Order): Action[] {
  switch (o.status) {
    case 'new':
      return [
        { label: 'Confirm', to: 'confirmed' },
        { label: 'Cancel', to: 'cancelled', danger: true },
      ]
    case 'confirmed':
      return [
        o.payment_method === 'UPI'
          ? { label: 'Mark paid', to: 'paid' }
          : { label: 'Delivered, cash received', to: 'delivered' },
        { label: 'Cancel', to: 'cancelled', danger: true },
      ]
    case 'paid':
      return [
        { label: 'Mark delivered', to: 'delivered' },
        { label: 'Cancel', to: 'cancelled', danger: true },
      ]
    default:
      return []
  }
}

export default function AdminOrders() {
  const [orders, setOrders] = useState<Order[]>([])
  const [group, setGroup] = useState<Group>('open')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [loaded, setLoaded] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('orders')
      .select(COLUMNS)
      .order('created_at', { ascending: false })
      .limit(100)
    if (error) setError('Could not load orders.')
    else {
      setError('')
      setOrders((data ?? []) as Order[])
    }
    setLoaded(true)
  }, [])

  useEffect(() => {
    load()
    const id = setInterval(() => {
      if (!document.hidden) load()
    }, 30000)
    const onVisible = () => {
      if (!document.hidden) load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load])

  async function setStatus(o: Order, to: Status) {
    if (to === 'cancelled' && !window.confirm(`Cancel ${o.order_no}? The pairs go back into stock.`)) {
      return
    }
    setBusy(o.id)
    const { error } = await supabase.from('orders').update({ status: to }).eq('id', o.id)
    setBusy('')
    if (error) setError('Could not update the order. Refresh and try again.')
    else await load()
  }

  const counts = (g: Group) => orders.filter((o) => (GROUPS[g] as readonly string[]).includes(o.status)).length
  const shown = orders.filter((o) => (GROUPS[group] as readonly string[]).includes(o.status))

  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight">Orders</h1>

      <div className="mt-4 flex gap-2" role="tablist">
        {(Object.keys(GROUPS) as Group[]).map((g) => (
          <button
            key={g}
            type="button"
            role="tab"
            aria-selected={group === g}
            onClick={() => setGroup(g)}
            className="rounded-control border border-ink px-3 py-2 text-sm hover:bg-ink hover:text-paper aria-selected:bg-ink aria-selected:text-paper"
          >
            {LABELS[g]} <span className="font-mono">{counts(g)}</span>
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-4 text-accent">
          {error}
        </p>
      )}
      {loaded && shown.length === 0 && <p className="mt-6 text-muted">Nothing here.</p>}

      <ul className="mt-4 divide-y divide-line border-y border-line">
        {shown.map((o) => {
          const wa = `https://wa.me/91${o.phone}?text=${encodeURIComponent(
            `Hi ${o.customer_name.split(' ')[0]}, this is Shoe Planet about your order ${o.order_no} (${inr(o.total_inr)}).`,
          )}`
          return (
            <li key={o.id} className="py-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-mono">
                  {o.order_no}
                  <span
                    className={`ml-3 border px-2 py-0.5 text-xs uppercase ${
                      o.status === 'new' ? 'border-accent text-accent' : 'border-line text-muted'
                    }`}
                  >
                    {o.status}
                  </span>
                </p>
                <p className="font-mono text-lg">{inr(o.total_inr)}</p>
              </div>
              <p className="mt-1 text-sm text-muted">
                {new Date(o.created_at).toLocaleString('en-IN')} · {o.payment_method}
              </p>

              <ul className="mt-3 text-sm">
                {o.order_items.map((i, idx) => (
                  <li key={idx}>
                    {i.product_name}, UK {i.size} × {i.qty}
                  </li>
                ))}
              </ul>

              <p className="mt-3 text-sm">
                <span className="font-semibold">{o.customer_name}</span>
                <br />
                {o.address}, {o.area}
                {o.notes && (
                  <>
                    <br />
                    <span className="text-muted">Note: {o.notes}</span>
                  </>
                )}
              </p>
              <p className="mt-2 text-sm">
                <a href={`tel:+91${o.phone}`} className="font-mono underline underline-offset-4">
                  {o.phone}
                </a>
                {' · '}
                <a
                  href={wa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4 hover:text-accent"
                >
                  WhatsApp
                </a>
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                {actionsFor(o).map((a) => (
                  <button
                    key={a.to}
                    type="button"
                    disabled={busy === o.id}
                    onClick={() => setStatus(o, a.to)}
                    className={
                      a.danger
                        ? 'rounded-control border border-ink px-4 py-2 text-sm hover:bg-ink hover:text-paper disabled:opacity-50'
                        : 'rounded-control bg-accent px-4 py-2 text-sm font-semibold text-accent-ink hover:brightness-90 disabled:opacity-50'
                    }
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}