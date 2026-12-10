import { Link } from 'react-router'
import { useCart } from '../context/cartContext'
import { inr } from '../lib/format'

export default function CartPage() {
  const { items, subtotal, setQty, remove } = useCart()

  if (items.length === 0) {
    return (
      <>
        <h1 className="text-2xl font-extrabold tracking-tight">Your cart</h1>
        <p className="mt-3 text-muted">It’s empty.</p>
        <Link to="/" className="mt-4 inline-block underline underline-offset-4">Browse the shop</Link>
      </>
    )
  }

  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight">Your cart</h1>
      <ul className="mt-6 divide-y divide-line border-y border-line">
        {items.map((i) => (
          <li key={`${i.productId}-${i.size}`} className="flex items-center justify-between gap-4 py-4">
            <div>
              <p className="text-sm text-muted">{i.brand}</p>
              <p className="font-medium">{i.name}</p>
              <p className="font-mono text-sm text-muted">UK {i.size}</p>
              <button
                type="button"
                onClick={() => remove(i.productId, i.size)}
                className="mt-1 text-sm underline underline-offset-4 hover:text-accent"
              >
                Remove
              </button>
            </div>
            <div className="flex items-center gap-4">
              <label className="sr-only" htmlFor={`q-${i.productId}-${i.size}`}>Quantity</label>
              <input
                id={`q-${i.productId}-${i.size}`}
                type="number"
                min={1}
                max={Math.min(10, i.maxStock)}
                value={i.qty}
                onChange={(e) => setQty(i.productId, i.size, Number(e.target.value) || 1)}
                className="w-16 rounded-control border border-ink bg-transparent px-2 py-1 font-mono"
              />
              <p className="w-24 text-right font-mono">{inr(i.price_inr * i.qty)}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex justify-between font-mono text-lg">
        <span>Subtotal</span>
        <span>{inr(subtotal)}</span>
      </div>
      <p className="mt-1 text-sm text-muted">Delivery fee is added at checkout, based on your area.</p>
      <button
        type="button"
        disabled
        className="mt-6 rounded-control bg-line px-5 py-3 font-semibold text-muted"
      >
        Checkout (coming next)
      </button>
    </>
  )
}