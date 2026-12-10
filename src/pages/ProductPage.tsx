import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { supabase } from '../lib/supabase'
import { useCart } from '../context/cartContext'
import { inr } from '../lib/format'
import ProductImage from '../components/ProductImage'
import type { Product } from '../types'

export default function ProductPage() {
  const { id } = useParams()
  const { add } = useCart()
  const [product, setProduct] = useState<Product | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing'>('loading')
  const [size, setSize] = useState<number | null>(null)
  const [added, setAdded] = useState(false)

  useEffect(() => {
    supabase
      .from('products')
      .select('id,name,brand,description,price_inr,images,product_sizes(size,stock)')
      .eq('id', id ?? '')
      .eq('active', true)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) setStatus('missing')
        else {
          setProduct(data as Product)
          setStatus('ready')
        }
      })
  }, [id])

  if (status === 'loading') return <p className="text-muted">Loading…</p>
  if (status === 'missing' || !product) {
    return (
      <p>
        We couldn’t find that pair.{' '}
        <Link to="/" className="underline underline-offset-4">Back to the shop</Link>
      </p>
    )
  }

  const sizes = [...product.product_sizes].sort((a, b) => a.size - b.size)
  const selected = sizes.find((s) => s.size === size)
  const images = product.images.slice(0, 4)

  function addToCart() {
    if (!product || !selected) return
    add({
      productId: product.id,
      name: product.name,
      brand: product.brand,
      size: selected.size,
      price_inr: product.price_inr,
      image: product.images[0],
      maxStock: selected.stock,
    })
    setAdded(true)
  }

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div className="grid grid-cols-2 gap-2">
        {(images.length ? images : [undefined]).map((src, i) => (
          <div key={i} className={i === 0 ? 'col-span-2' : ''}>
            <ProductImage src={src} alt={`${product.brand} ${product.name}`} label={product.brand} />
          </div>
        ))}
      </div>

      <div>
        <p className="text-sm text-muted">{product.brand}</p>
        <h1 className="text-2xl font-extrabold tracking-tight">{product.name}</h1>
        <p className="mt-2 font-mono text-lg">{inr(product.price_inr)}</p>
        {product.description && <p className="mt-4 max-w-prose text-muted">{product.description}</p>}

        <p className="mt-6 text-sm font-semibold">UK size</p>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Choose a size">
          {sizes.map((s) => (
            <button
              key={s.size}
              type="button"
              disabled={s.stock === 0}
              aria-pressed={size === s.size}
              onClick={() => {
                setSize(s.size)
                setAdded(false)
              }}
              className="min-w-12 rounded-control border border-ink px-3 py-2 font-mono text-sm hover:bg-ink hover:text-paper disabled:cursor-not-allowed disabled:border-line disabled:text-line disabled:line-through disabled:hover:bg-transparent disabled:hover:text-line aria-pressed:bg-ink aria-pressed:text-paper"
            >
              {s.size}
            </button>
          ))}
        </div>
        {selected && selected.stock <= 2 && (
          <p className="mt-2 text-sm text-accent">
            Only {selected.stock} left in UK {selected.size}.
          </p>
        )}

        <button
          type="button"
          disabled={!selected}
          onClick={addToCart}
          className="mt-6 w-full rounded-control bg-accent px-5 py-3 font-semibold text-accent-ink hover:brightness-90 active:brightness-75 disabled:cursor-not-allowed disabled:bg-line disabled:text-muted sm:w-auto"
        >
          {selected ? 'Add to cart' : 'Choose a size'}
        </button>
        {added && (
          <p className="mt-3 text-sm" role="status">
            Added. <Link to="/cart" className="underline underline-offset-4">View cart</Link>
          </p>
        )}
      </div>
    </div>
  )
}