import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../lib/supabase'
import { inr } from '../../lib/format'
import { primaryBtn } from '../../lib/ui'

type Row = {
  id: string
  name: string
  brand: string
  price_inr: number
  images: string[]
  active: boolean
  product_sizes: { size: number; stock: number }[]
}

export default function AdminProducts() {
  const [rows, setRows] = useState<Row[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('products')
      .select('id,name,brand,price_inr,images,active,product_sizes(size,stock)')
      .order('created_at', { ascending: false })
    if (error) setError('Could not load products.')
    else {
      setError('')
      setRows((data ?? []) as Row[])
    }
    setLoaded(true)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function toggle(r: Row) {
    const { error } = await supabase.from('products').update({ active: !r.active }).eq('id', r.id)
    if (error) setError('Could not update the product.')
    else load()
  }

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-extrabold tracking-tight">Products</h1>
        <Link to="/admin/products/new" className={primaryBtn}>
          Add product
        </Link>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-accent">
          {error}
        </p>
      )}
      {loaded && rows.length === 0 && <p className="mt-6 text-muted">No products yet.</p>}

      <ul className="mt-6 divide-y divide-line border-y border-line">
        {rows.map((r) => {
          const sizes = [...r.product_sizes].sort((a, b) => a.size - b.size)
          const total = sizes.reduce((n, s) => n + s.stock, 0)
          return (
            <li key={r.id} className={`flex gap-4 py-4 ${r.active ? '' : 'opacity-60'}`}>
              <div className="h-20 w-16 shrink-0 bg-line">
                {r.images[0] && <img src={r.images[0]} alt="" className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted">{r.brand}</p>
                <p className="font-medium">{r.name}</p>
                <p className="font-mono text-sm">{inr(r.price_inr)}</p>
                <p className={`mt-1 font-mono text-xs ${total === 0 ? 'text-accent' : 'text-muted'}`}>
                  {total === 0 ? 'Sold out' : sizes.map((s) => `${s.size}:${s.stock}`).join('  ')}
                </p>
                <div className="mt-2 flex gap-4 text-sm">
                  <Link to={`/admin/products/${r.id}`} className="underline underline-offset-4 hover:text-accent">
                    Edit
                  </Link>
                  <button
                    type="button"
                    onClick={() => toggle(r)}
                    className="underline underline-offset-4 hover:text-accent"
                  >
                    {r.active ? 'Hide from shop' : 'Show in shop'}
                  </button>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}