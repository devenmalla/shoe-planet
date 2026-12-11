import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'

const ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',').map((s) => s.trim()).filter(Boolean)

function secretKey(): string {
  try {
    return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!)['default']
  } catch {
    return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  }
}

const db = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), {
  auth: { persistSession: false },
})

const phoneNorm = (s: string) => {
  const d = s.replace(/[\s()-]/g, '')
  return d.length > 10 ? d.replace(/^(\+91|91|0)/, '') : d
}

const Body = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().max(20).transform(phoneNorm).pipe(z.string().regex(/^[6-9]\d{9}$/)),
  address: z.string().trim().min(8).max(300),
  area: z.string().trim().min(1).max(40),
  payment: z.enum(['UPI', 'COD']),
  notes: z.string().trim().max(300).optional(),
  items: z
    .array(z.object({
      productId: z.string().uuid(),
      size: z.number().int().min(1).max(15),
      qty: z.number().int().min(1).max(10),
    }))
    .min(1)
    .max(10),
})
type Body = z.infer<typeof Body>

const KNOWN: Record<string, number> = {
  out_of_stock: 409, unavailable: 409, bad_area: 400,
  invalid_items: 400, rate_limited: 429, too_many_open_orders: 429,
}

async function sha256(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function emailOwner(
  o: { order_no: string; total: number; items: { name: string; size: number; qty: number }[] },
  d: Body,
) {
  const key = Deno.env.get('RESEND_API_KEY')
  const to = Deno.env.get('OWNER_EMAIL')
  if (!key || !to) return
  const lines = o.items.map((i) => `- ${i.name}, UK ${i.size} x${i.qty}`).join('\n')
  const text =
    `New order ${o.order_no}\nTotal: Rs ${o.total} (${d.payment})\n\n${lines}\n\n` +
    `${d.name}\n${d.phone}\n${d.area}\n${d.address}`
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'Shoe Planet <onboarding@resend.dev>',
      to: [to],
      subject: `New order ${o.order_no}`,
      text,
    }),
    signal: AbortSignal.timeout(4000),
  })
  if (!res.ok) console.error('email failed', res.status)
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin')
  const cors = {
    'Access-Control-Allow-Origin': origin && ORIGINS.includes(origin) ? origin : (ORIGINS[0] ?? ''),
    'Access-Control-Allow-Headers': 'apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
  const reply = (body: unknown, status = 200) =>
    new Response(body === null ? null : JSON.stringify(body), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json' },
    })

  if (origin && !ORIGINS.includes(origin)) return reply({ error: 'forbidden' }, 403)
  if (req.method === 'OPTIONS') return reply(null, 204)
  if (req.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405)
  if (Number(req.headers.get('content-length') ?? 0) > 10_000) return reply({ error: 'too_large' }, 413)

  let raw: unknown
  try { raw = await req.json() } catch { return reply({ error: 'invalid_input' }, 400) }

  const parsed = Body.safeParse(raw)
  if (!parsed.success) return reply({ error: 'invalid_input' }, 400)
  const d = parsed.data

  const ip = (
    req.headers.get('cf-connecting-ip') ??
    req.headers.get('x-forwarded-for')?.split(',')[0] ??
    'unknown'
  ).trim()
  const ipHash = await sha256(ip + (Deno.env.get('IP_SALT') ?? ''))

  const { data, error } = await db.rpc('create_order', {
    p_name: d.name, p_phone: d.phone, p_address: d.address, p_area: d.area,
    p_payment: d.payment, p_notes: d.notes ?? null, p_items: d.items, p_ip_hash: ipHash,
  })

  if (error) {
    const status = KNOWN[error.message]
    if (status) return reply({ error: error.message }, status)
    console.error('create_order failed', error.code)
    return reply({ error: 'server_error' }, 500)
  }

  try { await emailOwner(data, d) } catch (e) { console.error('email error', String(e)) }

  return reply({ order_no: data.order_no, token: data.token, total: data.total })
})