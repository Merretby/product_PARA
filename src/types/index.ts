export interface Product {
  id: number
  name: string
  price: number
  category: string
  /** Derived from the first words of the name; the source PDF has no brand field. */
  brand: string | null
  image: string | null
  hasImage: boolean
}

export interface Category {
  id: number
  name: string
  count: number
  firstId: number
  lastId: number
}

export interface Catalogue {
  products: Product[]
  categories: Category[]
  brands: { name: string; count: number }[]
  byId: Map<number, Product>
}

export type Sort = 'number' | 'az' | 'za' | 'price-asc' | 'price-desc'

export interface Filters {
  query: string
  category: string
  brand: string
  onlySelected: boolean
  onlyWithoutImage: boolean
  sort: Sort
  page: number
}
