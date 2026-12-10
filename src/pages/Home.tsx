import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../lib/supabase'
import { inr } from '../lib/format'
import ProductImage from '../components/ProductImage'
import type { Product } from '../types'

export default function Home() {
  const [products, setProducts] = useState<Product[]>([])
  const [loaded, setLoaded] = useState(false)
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
        setLoaded(true)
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
      {loaded && !error && products.length === 0 && (
        <p className="mt-10 text-muted">No pairs listed right now. Check back soon.</p>
      )}

      <ul className="mt-10 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
        {products.map((p) => {
          const soldOut = p.product_sizes.every((s) => s.stock === 0)
          return (
            <li key={p.id}>
              <Link to={`/product/${p.id}`} className="group block">
                <ProductImage src={p.images[0]} alt={`${p.brand} ${p.name}`} label={p.brand} />
                <p className="mt-2 text-sm text-muted">{p.brand}</p>
                <p className="font-medium group-hover:underline underline-offset-4">{p.name}</p>
                <p className="font-mono text-sm">
                  {inr(p.price_inr)}
                  {soldOut && <span className="ml-2 text-accent">Sold out</span>}
                </p>
              </Link>
            </li>
          )
        })}
      </ul>
    </>
  )
}