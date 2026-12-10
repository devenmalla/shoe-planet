export type ProductSize = { size: number; stock: number }

export type Product = {
  id: string
  name: string
  brand: string
  price_inr: number
  images: string[]
  product_sizes: ProductSize[]
}