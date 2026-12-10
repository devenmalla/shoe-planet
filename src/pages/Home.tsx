import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.ts'
import type { Product } from '../types/index.ts'

export default function Home() {
  const [products, setProducts] = useState<Product[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    supabase
      .from('products')
      .select('id,name,brand,price_inr,images,product_sizes(size,stock)')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) setError('Could not load products.')
        else setProducts((data ?? []) as Product[])
      })
  }, [])

  return (
    <>
      <h1 className="max-w-xl text-3xl font-extrabold leading-tight tracking-tight">
        Sneakers in Dimapur. Delivered to your door.
      </h1>
      <p className="mt-3 max-w-xl text-muted">
        Order on the site, we confirm on WhatsApp, you pay by Google Pay or cash on delivery.
      </p>

      {error && <p className="mt-6 text-accent">{error}</p>}

      <ul className="mt-10 divide-y divide-line border-y border-line">
        {products.map((p) => (
          <li key={p.id} className="flex items-baseline justify-between py-3">
            <span>
              <span className="text-muted">{p.brand}</span> {p.name}
            </span>
            <span className="font-mono">₹{p.price_inr.toLocaleString('en-IN')}</span>
          </li>
        ))}
      </ul>
    </>
  )
}