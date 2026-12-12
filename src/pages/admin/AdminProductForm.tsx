import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '../../lib/supabase'
import { removeImages, uploadProductImage } from '../../lib/images'
import { inputClass, primaryBtn } from '../../lib/ui'
import Field from '../../components/Field'

const SIZE_OPTIONS = [5, 6, 7, 8, 9, 10, 11, 12]
const MAX_PHOTOS = 4

const schema = z.object({
  name: z.string().trim().min(2, 'Enter a name').max(120),
  brand: z.string().trim().min(1, 'Enter a brand').max(60),
  price: z.string().regex(/^\d{1,6}$/, 'Whole rupees only, no commas'),
  description: z.string().trim().max(2000).optional(),
  active: z.boolean(),
})
type FormValues = z.infer<typeof schema>

export default function AdminProductForm() {
  const { id: routeId } = useParams()
  const isNew = !routeId
  const navigate = useNavigate()
  const newId = useMemo(() => crypto.randomUUID(), [])
  const id = routeId ?? newId

  const [images, setImages] = useState<string[]>([])
  const [removed, setRemoved] = useState<string[]>([])
  const [stock, setStock] = useState<Record<number, string>>({})
  const [loading, setLoading] = useState(!isNew)
  const [missing, setMissing] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', brand: '', price: '', description: '', active: true },
  })

  useEffect(() => {
    if (isNew) return
    supabase
      .from('products')
      .select('name,brand,description,price_inr,images,active,product_sizes(size,stock)')
      .eq('id', routeId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) {
          setMissing(true)
          setLoading(false)
          return
        }
        reset({
          name: data.name,
          brand: data.brand,
          price: String(data.price_inr),
          description: data.description ?? '',
          active: data.active,
        })
        setImages(data.images ?? [])
        const s: Record<number, string> = {}
        for (const r of data.product_sizes as { size: number; stock: number }[]) s[r.size] = String(r.stock)
        setStock(s)
        setLoading(false)
      })
  }, [isNew, routeId, reset])

  async function onFiles(files: FileList | null) {
    if (!files?.length) return
    setError('')
    const room = MAX_PHOTOS - images.length
    if (room <= 0) {
      setError(`Up to ${MAX_PHOTOS} photos per pair.`)
      return
    }
    setUploading(true)
    try {
      const added: string[] = []
      for (const f of Array.from(files).slice(0, room)) {
        added.push(await uploadProductImage(id, f))
      }
      setImages((prev) => [...prev, ...added])
    } catch {
      setError('Couldn’t upload a photo. Try a JPG or PNG.')
    } finally {
      setUploading(false)
    }
  }

  function removeImage(url: string) {
    setImages((prev) => prev.filter((u) => u !== url))
    setRemoved((prev) => [...prev, url])
  }

  function makeCover(url: string) {
    setImages((prev) => [url, ...prev.filter((u) => u !== url)])
  }

  async function onSubmit(v: FormValues) {
    setError('')
    const rows = SIZE_OPTIONS.flatMap((size) => {
      const raw = (stock[size] ?? '').trim()
      return raw === '' ? [] : [{ size, raw }]
    })
    if (rows.some((r) => !/^\d{1,3}$/.test(r.raw))) {
      setError('Stock must be a whole number, 0 or more.')
      return
    }
    if (rows.length === 0) {
      setError('Add stock for at least one size.')
      return
    }

    const product = {
      name: v.name,
      brand: v.brand,
      description: v.description || null,
      price_inr: Number(v.price),
      images,
      active: v.active,
    }
    const res = isNew
      ? await supabase.from('products').insert({ id, ...product })
      : await supabase.from('products').update(product).eq('id', id)
    if (res.error) {
      setError('Could not save the product.')
      return
    }

    const up = await supabase
      .from('product_sizes')
      .upsert(rows.map((r) => ({ product_id: id, size: r.size, stock: Number(r.raw) })))
    const cleared = SIZE_OPTIONS.filter((s) => !rows.some((r) => r.size === s))
    const del = cleared.length
      ? await supabase.from('product_sizes').delete().eq('product_id', id).in('size', cleared)
      : null
    if (up.error || del?.error) {
      setError('The product saved, but the sizes did not. Open it again and re-check the sizes.')
      return
    }

    await removeImages(removed)
    navigate('/admin/products')
  }

  if (loading) return <p className="text-muted">Loading…</p>
  if (missing) {
    return (
      <p>
        Product not found.{' '}
        <Link to="/admin/products" className="underline underline-offset-4">
          Back to products
        </Link>
      </p>
    )
  }

  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight">{isNew ? 'Add product' : 'Edit product'}</h1>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 max-w-2xl space-y-6">
        <Field label="Name" htmlFor="name" error={errors.name?.message}>
          <input id="name" className={inputClass} {...register('name')} />
        </Field>
        <Field label="Brand" htmlFor="brand" error={errors.brand?.message}>
          <input id="brand" className={inputClass} {...register('brand')} />
        </Field>
        <Field label="Price (₹)" htmlFor="price" error={errors.price?.message}>
          <input id="price" inputMode="numeric" className={`${inputClass} font-mono`} {...register('price')} />
        </Field>
        <Field label="Description (optional)" htmlFor="description" error={errors.description?.message}>
          <textarea id="description" rows={3} className={inputClass} {...register('description')} />
        </Field>

        <div>
          <p className="text-sm font-semibold">
            Photos ({images.length}/{MAX_PHOTOS})
          </p>
          <p className="text-sm text-muted">
            Use the same plain background for every pair. The first photo is the cover.
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {images.map((url, i) => (
              <li key={url}>
                <div className="aspect-4/5 overflow-hidden bg-line">
                  <img src={url} alt="" className="h-full w-full object-cover" />
                </div>
                <div className="mt-1 flex justify-between text-sm">
                  {i === 0 ? (
                    <span className="text-muted">Cover</span>
                  ) : (
                    <button type="button" onClick={() => makeCover(url)} className="underline underline-offset-4">
                      Make cover
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removeImage(url)}
                    className="underline underline-offset-4 hover:text-accent"
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {images.length < MAX_PHOTOS && (
            <label className="mt-3 inline-block cursor-pointer rounded-control border border-ink px-4 py-2 text-sm hover:bg-ink hover:text-paper has-focus-visible:outline-2 has-focus-visible:outline-accent">
              {uploading ? 'Uploading…' : 'Add photos'}
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={uploading}
                className="sr-only"
                onChange={(e) => {
                  onFiles(e.target.files)
                  e.target.value = ''
                }}
              />
            </label>
          )}
        </div>

        <fieldset>
          <legend className="text-sm font-semibold">Stock by UK size</legend>
          <p className="text-sm text-muted">
            Pairs free to sell now. Leave blank for sizes you don’t carry. Pairs held for unconfirmed
            orders are already taken off.
          </p>
          <div className="mt-3 grid grid-cols-4 gap-3 sm:grid-cols-8">
            {SIZE_OPTIONS.map((s) => (
              <div key={s}>
                <label htmlFor={`s${s}`} className="block font-mono text-sm">
                  UK {s}
                </label>
                <input
                  id={`s${s}`}
                  inputMode="numeric"
                  value={stock[s] ?? ''}
                  onChange={(e) => setStock((p) => ({ ...p, [s]: e.target.value }))}
                  className={`${inputClass} font-mono`}
                />
              </div>
            ))}
          </div>
        </fieldset>

        <label className="flex items-center gap-3">
          <input type="checkbox" className="accent-accent" {...register('active')} />
          <span>Show in shop</span>
        </label>

        {error && (
          <p role="alert" className="text-accent">
            {error}
          </p>
        )}
        <div className="flex items-center gap-5">
          <button type="submit" disabled={isSubmitting || uploading} className={primaryBtn}>
            {isSubmitting ? 'Saving…' : 'Save'}
          </button>
          <Link to="/admin/products" className="underline underline-offset-4">
            Cancel
          </Link>
        </div>
      </form>
    </>
  )
}