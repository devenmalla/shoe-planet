import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { QRCodeSVG } from 'qrcode.react'
import { getOrder, type OrderView } from '../lib/orders'
import { WHATSAPP } from '../lib/config'
import { inr } from '../lib/format'
import { primaryBtn } from '../lib/ui'

const CLOSED = ['delivered', 'cancelled', 'expired']

function NotFound() {
  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight">Order not found</h1>
      <p className="mt-3 max-w-prose text-muted">
        Check that you opened the full link, including everything after the # sign. If you’ve lost
        it, call the shop on +91 93669 32310 with your order number.
      </p>
      <Link to="/" className="mt-4 inline-block underline underline-offset-4">
        Back to the shop
      </Link>
    </>
  )
}

export default function OrderPage() {
  const { orderNo } = useParams()
  const token = useLocation().hash.slice(1)
  const [order, setOrder] = useState<OrderView | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading')
  const [copied, setCopied] = useState('')
  const done = useRef(false)

  useEffect(() => {
    if (!orderNo || !token) return
    let stop = false
    const load = async () => {
      try {
        const o = await getOrder(orderNo, token)
        if (stop) return
        if (!o) {
          setState('missing')
          return
        }
        done.current = CLOSED.includes(o.status)
        setOrder(o)
        setState('ready')
      } catch {
        if (!stop) setState((s) => (s === 'ready' ? s : 'error'))
      }
    }
        load()
    const id = setInterval(() => {
      if (!done.current && !document.hidden) load()
    }, 20000)
    const onVisible = () => {
      if (!document.hidden && !done.current) load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stop = true
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [orderNo, token])

  async function copy(text: string, tag: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(tag)
      setTimeout(() => setCopied(''), 1500)
    } catch {
      // clipboard blocked: the text stays visible on the page
    }
  }

  if (!orderNo || !token || state === 'missing') return <NotFound />
  if (state === 'loading') return <p className="text-muted">Loading your order…</p>
  if (state === 'error' || !order) {
    return <p>Couldn’t load your order. Check your connection and refresh the page.</p>
  }

  const wa = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(
    `Hi, I placed order ${order.order_no} on the website. Please confirm.`,
  )}`
  const upiUrl = order.upi_id
    ? `upi://pay?pa=${encodeURIComponent(order.upi_id)}&pn=${encodeURIComponent(
        order.upi_name ?? 'Shoe Planet',
      )}&am=${order.total_inr}&cu=INR&tn=${encodeURIComponent(order.order_no)}`
    : null

  let panel
  if (order.status === 'new') {
    panel = (
      <>
        <h2 className="text-lg font-semibold">Order received</h2>
        <p className="mt-1 max-w-prose text-muted">
          The shop will check your pair and confirm shortly. Message us to speed it up.
        </p>
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          className={`${primaryBtn} mt-4 inline-block`}
        >
          Message the shop on WhatsApp
        </a>
      </>
    )
  } else if (order.status === 'confirmed' && order.payment_method === 'UPI' && upiUrl) {
    panel = (
      <>
        <h2 className="text-lg font-semibold">
          Confirmed. Pay {inr(order.total_inr)} by Google Pay
        </h2>
        <p className="mt-1 max-w-prose text-muted">
          Pay the exact amount and put {order.order_no} in the note. We dispatch after the payment
          shows in the shop’s account.
        </p>
        <div className="mt-4 flex flex-wrap items-start gap-6">
          <div className="bg-white p-3">
            <QRCodeSVG value={upiUrl} size={176} />
          </div>
          <div className="space-y-3 text-sm">
            <p>
              UPI ID
              <span className="block break-all font-mono text-base">{order.upi_id}</span>
            </p>
            <button
              type="button"
              onClick={() => copy(order.upi_id ?? '', 'upi')}
              className="rounded-control border border-ink px-3 py-2 hover:bg-ink hover:text-paper"
            >
              {copied === 'upi' ? 'Copied' : 'Copy UPI ID'}
            </button>
            <p>
              <a href={upiUrl} className="underline underline-offset-4 hover:text-accent">
                Open in my UPI app (phones)
              </a>
            </p>
          </div>
        </div>
      </>
    )
  } else if (order.status === 'confirmed') {
    panel = (
      <>
        <h2 className="text-lg font-semibold">Confirmed</h2>
        <p className="mt-1 max-w-prose text-muted">
          {order.payment_method === 'COD'
            ? `Keep ${inr(order.total_inr)} ready. You pay when the order arrives.`
            : 'The shop will message you with payment details.'}
        </p>
      </>
    )
  } else if (order.status === 'paid') {
    panel = (
      <>
        <h2 className="text-lg font-semibold">Payment received</h2>
        <p className="mt-1 text-muted">We’ll dispatch your order shortly.</p>
      </>
    )
  } else if (order.status === 'delivered') {
    panel = <h2 className="text-lg font-semibold">Delivered. Thank you for shopping with us.</h2>
  } else {
    panel = (
      <>
        <h2 className="text-lg font-semibold">
          {order.status === 'expired' ? 'This order expired' : 'This order was cancelled'}
        </h2>
        <p className="mt-1 max-w-prose text-muted">
          The pairs went back on the shelf. You can place a new order, or call the shop.
        </p>
        <Link to="/" className="mt-3 inline-block underline underline-offset-4">
          Back to the shop
        </Link>
      </>
    )
  }

  return (
    <div className="max-w-xl">
      <p className="font-mono text-sm text-muted">{order.order_no}</p>
      <h1 className="text-2xl font-extrabold tracking-tight">
        Thanks, {order.customer_name.split(' ')[0]}
      </h1>

      <section className="mt-6 border-y border-line py-5" aria-live="polite">
        {panel}
      </section>

      <h2 className="mt-8 font-semibold">Your order</h2>
      <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
        {order.items.map((i, idx) => (
          <li key={idx} className="flex justify-between gap-3 py-2">
            <span>
              {i.name}
              <span className="block font-mono text-muted">
                UK {i.size} × {i.qty}
              </span>
            </span>
            <span className="font-mono">{inr(i.unit_price_inr * i.qty)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 space-y-1 font-mono text-sm">
        <p className="flex justify-between">
          <span>Items</span>
          <span>{inr(order.subtotal_inr)}</span>
        </p>
        <p className="flex justify-between">
          <span>Delivery to {order.area}</span>
          <span>{order.delivery_fee_inr ? inr(order.delivery_fee_inr) : 'Free'}</span>
        </p>
        <p className="flex justify-between text-base font-semibold">
          <span>Total</span>
          <span>{inr(order.total_inr)}</span>
        </p>
      </div>

      {!CLOSED.includes(order.status) && (
        <p className="mt-6 text-sm text-muted">
          This page is your only way back to the order. Bookmark it, or{' '}
          <button
            type="button"
            onClick={() => copy(window.location.href, 'link')}
            className="underline underline-offset-4 hover:text-accent"
          >
            {copied === 'link' ? 'link copied' : 'copy the link'}
          </button>
          . It updates by itself when the shop confirms.
        </p>
      )}
    </div>
  )
}