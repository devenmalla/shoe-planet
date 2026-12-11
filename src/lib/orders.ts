import { supabase } from './supabase'

export type OrderInput = {
  name: string
  phone: string
  address: string
  area: string
  payment: 'UPI' | 'COD'
  notes?: string
  items: { productId: string; size: number; qty: number }[]
}

export type OrderView = {
  order_no: string
  status: 'new' | 'confirmed' | 'paid' | 'delivered' | 'cancelled' | 'expired'
  payment_method: 'UPI' | 'COD'
  customer_name: string
  area: string
  subtotal_inr: number
  delivery_fee_inr: number
  total_inr: number
  created_at: string
  items: { name: string; size: number; qty: number; unit_price_inr: number }[]
  upi_id: string | null
  upi_name: string | null
}

export async function placeOrder(
  input: OrderInput,
): Promise<{ order_no: string; token: string; total: number }> {
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-order`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    },
    body: JSON.stringify(input),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? 'server_error')
  return body
}

export async function getOrder(orderNo: string, token: string): Promise<OrderView | null> {
  const { data, error } = await supabase.rpc('get_order', {
    p_order_no: orderNo,
    p_token: token,
  })
  if (error) throw error
  return (data as OrderView | null) ?? null
}