export type ProductSize = { size: number; stock: number }

export type Product = {
  id: string
  name: string
  brand: string
  description?: string | null
  price_inr: number
  images: string[]
  product_sizes: ProductSize[]
}

export type CartItem = {
  productId: string
  name: string
  brand: string
  size: number
  price_inr: number
  image?: string
  maxStock: number
  qty: number
}