import { createContext, useContext } from 'react'
import type { CartItem } from '../types'

export type CartApi = {
  items: CartItem[]
  count: number
  subtotal: number
  add: (item: Omit<CartItem, 'qty'>) => void
  setQty: (productId: string, size: number, qty: number) => void
  remove: (productId: string, size: number) => void
  clear: () => void
}

export const CartContext = createContext<CartApi | null>(null)

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside CartProvider')
  return ctx
}