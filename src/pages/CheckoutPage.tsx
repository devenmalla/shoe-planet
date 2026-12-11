import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '../lib/supabase'
import { placeOrder } from '../lib/orders'
import { inr } from '../lib/format'
import { inputClass, primaryBtn } from '../lib/ui'
import { useCart } from '../context/cartContext'
import Field from '../components/Field'

const phoneOk = (s: string) => {
  const d = s.replace(/[\s()-]/g, '')
  const n = d.length > 10 ? d.replace(/^(\+91|91|0)/, '') : d
  return /^[6-9]\d{9}$/.test(n)
}

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(80),
  phone: z.string().refine(phoneOk, 'Enter a valid 10-digit mobile number'),
  address: z.string().trim().min(8, 'Enter your full address and a landmark').max(300),
  area: z.string().min(1, 'Choose your delivery area'),
  payment: z.enum(['UPI', 'COD']),
  notes: z.string().trim().max(300).optional(),
})
type FormValues = z.infer<typeof schema>
type Area = { area: string; fee_inr: number }

const MESSAGES: Record<string, string> = {
  out_of_stock: 'A pair in your cart just sold out in that size. Please review your cart.',
  unavailable: 'A pair in your cart is no longer available. Please review your cart.',
  too_many_open_orders:
    'You already have orders waiting for confirmation. Please wait for the shop to confirm them, or call us.',
  rate_limited: 'Too many orders from this connection. Please try again later or call us.',
  bad_area: 'We don’t deliver to that area.',
  invalid_input: 'Please check the form and try again.',
  server_error: 'Something went wrong. Please try again, or call us.',
}

export default function CheckoutPage() {
  const { items, subtotal, clear } = useCart()
  const navigate = useNavigate()
  const [areas, setAreas] = useState<Area[]>([])
  const [formError, setFormError] = useState('')
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', phone: '', address: '', area: '', payment: 'UPI', notes: '' },
  })

  useEffect(() => {
    supabase
      .from('delivery_areas')
      .select('area,fee_inr')
      .eq('active', true)
      .order('area')
      .then(({ data }) => setAreas((data ?? []) as Area[]))
  }, [])

  const fee = areas.find((a) => a.area === watch('area'))?.fee_inr ?? 0

  if (items.length === 0) {
    return (
      <>
        <h1 className="text-2xl font-extrabold tracking-tight">Checkout</h1>
        <p className="mt-3 text-muted">Your cart is empty.</p>
        <Link to="/" className="mt-4 inline-block underline underline-offset-4">
          Browse the shop
        </Link>
      </>
    )
  }

  async function onSubmit(v: FormValues) {
    setFormError('')
    try {
      const r = await placeOrder({
        ...v,
        notes: v.notes || undefined,
        items: items.map((i) => ({ productId: i.productId, size: i.size, qty: i.qty })),
      })
      navigate(`/order/${r.order_no}#${r.token}`, { replace: true })
      clear()
    } catch (e) {
      setFormError(MESSAGES[(e as Error).message] ?? MESSAGES.server_error)
    }
  }

  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight">Checkout</h1>
      <div className="mt-6 grid gap-10 md:grid-cols-[1fr_20rem]">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          <Field label="Full name" htmlFor="name" error={errors.name?.message}>
            <input id="name" autoComplete="name" className={inputClass} {...register('name')} />
          </Field>
          <Field label="Mobile number (WhatsApp)" htmlFor="phone" error={errors.phone?.message}>
            <input
              id="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              className={`${inputClass} font-mono`}
              {...register('phone')}
            />
          </Field>
          <Field label="Delivery area" htmlFor="area" error={errors.area?.message}>
            <select id="area" className={inputClass} {...register('area')}>
              <option value="">Choose…</option>
              {areas.map((a) => (
                <option key={a.area} value={a.area}>
                  {a.area}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Address and landmark" htmlFor="address" error={errors.address?.message}>
            <textarea
              id="address"
              rows={3}
              autoComplete="street-address"
              className={inputClass}
              {...register('address')}
            />
          </Field>
          <Field label="Notes (optional)" htmlFor="notes" error={errors.notes?.message}>
            <input id="notes" className={inputClass} {...register('notes')} />
          </Field>

          <fieldset>
            <legend className="text-sm font-semibold">Payment</legend>
            <div className="mt-2 space-y-2">
              <label className="flex gap-3 border border-line p-3 has-checked:border-ink">
                <input type="radio" value="UPI" className="mt-1 accent-accent" {...register('payment')} />
                <span>
                  Google Pay (UPI)
                  <span className="block text-sm text-muted">
                    Pay after the shop confirms. The details appear on your order page.
                  </span>
                </span>
              </label>
              <label className="flex gap-3 border border-line p-3 has-checked:border-ink">
                <input type="radio" value="COD" className="mt-1 accent-accent" {...register('payment')} />
                <span>
                  Cash on delivery
                  <span className="block text-sm text-muted">Pay when your order arrives.</span>
                </span>
              </label>
            </div>
          </fieldset>

          {formError && (
            <p role="alert" className="text-accent">
              {formError}
            </p>
          )}
          <button type="submit" disabled={isSubmitting} className={primaryBtn}>
            {isSubmitting ? 'Placing order…' : 'Place order'}
          </button>
          <p className="text-sm text-muted">
            Placing an order doesn’t charge you. The shop confirms it first.
          </p>
        </form>

        <aside className="h-fit border-t border-line pt-4 md:sticky md:top-6 md:border-t-0 md:pt-0">
          <h2 className="font-semibold">Your order</h2>
          <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
            {items.map((i) => (
              <li key={`${i.productId}-${i.size}`} className="flex justify-between gap-3 py-2">
                <span>
                  {i.name}
                  <span className="block font-mono text-muted">
                    UK {i.size} × {i.qty}
                  </span>
                </span>
                <span className="font-mono">{inr(i.price_inr * i.qty)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 space-y-1 font-mono text-sm">
            <p className="flex justify-between">
              <span>Items</span>
              <span>{inr(subtotal)}</span>
            </p>
            <p className="flex justify-between">
              <span>Delivery</span>
              <span>{watch('area') ? (fee ? inr(fee) : 'Free') : '--'}</span>
            </p>
            <p className="flex justify-between text-base font-semibold">
              <span>Total</span>
              <span>{inr(subtotal + fee)}</span>
            </p>
          </div>
          <p className="mt-2 text-xs text-muted">
            The final total is calculated by the shop’s server when you place the order.
          </p>
        </aside>
      </div>
    </>
  )
}