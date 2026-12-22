import type { Catalogue, Category, Filters, Product } from '../types'

export const PAGE_SIZE = 48

export const defaultFilters: Filters = {
  query: '', category: '', brand: '', onlySelected: false, onlyWithoutImage: false, sort: 'number', page: 1,
}

/** Lower-case, accent-free, punctuation as spaces: "L'Oréal" -> "l oreal". */
export const normalise = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

// Each name is kept with and without spaces, so "loreal" finds "L'OREAL".
const searchText = new WeakMap<Product, [string, string]>()
const matches = (p: Product, word: string) => {
  let t = searchText.get(p)
  if (!t) {
    const spaced = normalise(p.name)
    searchText.set(p, (t = [spaced, spaced.replaceAll(' ', '')]))
  }
  return t[0].includes(word) || (word.length >= 4 && t[1].includes(word))
}

export function buildCatalogue(products: Product[], categories: Category[]): Catalogue {
  const counts = new Map<string, number>()
  for (const p of products) if (p.brand) counts.set(p.brand, (counts.get(p.brand) ?? 0) + 1)
  const brands = [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  return { products, categories, brands, byId: new Map(products.map((p) => [p.id, p])) }
}

export async function loadCatalogue(): Promise<Catalogue> {
  const get = async (url: string) => {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`${url}: ${res.status}`)
    return res.json()
  }
  const [products, categories] = await Promise.all([get('/data/products.json'), get('/data/categories.json')])
  return buildCatalogue(products, categories)
}

const collator = new Intl.Collator('fr', { numeric: true })

export function filterProducts(products: Product[], f: Filters, selected: ReadonlySet<number>): Product[] {
  const query = normalise(f.query.replace(/^\s*n\s*[°º]\s*/i, ''))
  const words = query.split(' ').filter(Boolean)
  const number = /^\d+$/.test(query) ? Number(query) : null

  let list = products.filter(
    (p) =>
      (!f.category || p.category === f.category) &&
      (!f.brand || p.brand === f.brand) &&
      (!f.onlySelected || selected.has(p.id)) &&
      (!f.onlyWithoutImage || !p.hasImage) &&
      (p.id === number || words.every((w) => matches(p, w))),
  )
  switch (f.sort) {
    case 'az': list.sort((a, b) => collator.compare(a.name, b.name)); break
    case 'za': list.sort((a, b) => collator.compare(b.name, a.name)); break
    case 'price-asc': list.sort((a, b) => a.price - b.price || a.id - b.id); break
    case 'price-desc': list.sort((a, b) => b.price - a.price || a.id - b.id); break
  }
  // Typing a product number always puts that exact product first.
  if (number !== null) {
    const i = list.findIndex((p) => p.id === number)
    if (i > 0) list = [list[i], ...list.slice(0, i), ...list.slice(i + 1)]
  }
  return list
}
