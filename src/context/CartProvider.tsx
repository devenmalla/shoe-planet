import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { CartContext, type CartApi } from './cartContext'
import type { CartItem } from '../types'

const KEY = 'sp_cart_v1'
const MAX_QTY = 10

function load(): CartItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw.filter(
      (i) =>
        i &&
        typeof i.productId === 'string' &&
        typeof i.name === 'string' &&
        typeof i.brand === 'string' &&
        typeof i.size === 'number' &&
        typeof i.price_inr === 'number' &&
        typeof i.qty === 'number' &&
        typeof i.maxStock === 'number',
    )
  } catch {
    return []
  }
}

export default function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(load)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(items))
    } catch {
      // storage unavailable: the cart still works for this visit
    }
  }, [items])

  const api = useMemo<CartApi>(
    () => ({
      items,
      count: items.reduce((n, i) => n + i.qty, 0),
      subtotal: items.reduce((n, i) => n + i.qty * i.price_inr, 0),
      add: (item) =>
        setItems((prev) => {
          const cap = Math.min(MAX_QTY, item.maxStock)
          const found = prev.find((i) => i.productId === item.productId && i.size === item.size)
          if (found) {
            return prev.map((i) =>
              i === found
                ? { ...i, qty: Math.min(cap, i.qty + 1), maxStock: item.maxStock, price_inr: item.price_inr }
                : i,
            )
          }
          return [...prev, { ...item, qty: 1 }]
        }),
      setQty: (id, size, qty) =>
        setItems((prev) =>
          prev.map((i) =>
            i.productId === id && i.size === size
              ? { ...i, qty: Math.max(1, Math.min(qty, MAX_QTY, i.maxStock)) }
              : i,
          ),
        ),
      remove: (id, size) =>
        setItems((prev) => prev.filter((i) => !(i.productId === id && i.size === size))),
      clear: () => setItems([]),
    }),
    [items],
  )

  return <CartContext.Provider value={api}>{children}</CartContext.Provider>
}