import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Category, Product } from '../src/types'
import { buildCatalogue, defaultFilters, filterProducts } from '../src/utils/catalogue'
import { formatPrice, formatShare } from '../src/utils/format'
import { buildPdf } from '../src/utils/pdf'

const json = (f: string) => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8'))
const products: Product[] = json('products')
const categories: Category[] = json('categories')
const none = new Set<number>()
const find = (f: Partial<typeof defaultFilters>, sel = none) => filterProducts(products, { ...defaultFilters, ...f }, sel)
const noImages = async () => new Map()

describe('catalogue data', () => {
  it('has every product, in order, in its category range', () => {
    expect(products.map((p) => p.id)).toEqual(Array.from({ length: 12779 }, (_, i) => i + 1))
    expect(categories).toHaveLength(232)
    for (const c of categories) {
      const inside = products.filter((p) => p.category === c.name)
      expect([inside.length, inside[0].id, inside.at(-1)!.id]).toEqual([c.count, c.firstId, c.lastId])
    }
  })
  it('has a file for every image and none for the others', () => {
    expect(products.filter((p) => p.hasImage)).toHaveLength(12309)
    expect(products.filter((p) => p.hasImage && !existsSync(`public${p.image}`))).toEqual([])
    expect(products.filter((p) => !p.hasImage && p.image)).toEqual([])
  })
})

describe('search and filters', () => {
  it('puts an exact product number first', () => {
    expect(find({ query: '230' })[0].id).toBe(230)
    expect(find({ query: 'n° 12' })[0].id).toBe(12)
    expect(find({ query: '230', sort: 'price-asc' })[0].id).toBe(230)
  })
  it('ignores accents, case, punctuation and word order', () => {
    expect(find({ query: 'loreal' }).length).toBeGreaterThan(50)
    expect(find({ query: 'loreal' })).toEqual(find({ query: "l'Oréal" }))
    expect(find({ query: 'bain adopt fleur' }).map((p) => p.id)).toContain(1)
  })
  it('combines filters', () => {
    expect(find({ onlyWithoutImage: true })).toHaveLength(470)
    expect(find({ category: 'Accessoires' })).toHaveLength(29)
    expect(find({ category: 'Accessoires', onlySelected: true }, new Set([1, 5000])).map((p) => p.id)).toEqual([1])
    const nuxe = buildCatalogue(products, categories).brands.find((b) => b.name === 'NUXE')!
    expect(find({ brand: 'NUXE' })).toHaveLength(nuxe.count)
  })
  it('sorts without changing the catalogue', () => {
    const prices = find({ sort: 'price-desc' }).map((p) => p.price)
    expect(prices).toEqual([...prices].sort((a, b) => b - a))
    expect(products[0].id).toBe(1)
  })
})

describe('formatting', () => {
  it('formats prices and shares', () => {
    expect(formatPrice(3298)).toBe('3\u00a0298,00\u00a0MAD')
    expect(formatPrice(143.55)).toBe('143,55\u00a0MAD')
    expect(formatShare(1, 12779)).toContain('moins de')
  })
})

describe('pdf', () => {
  const pdf = async (list: Product[]) => buildPdf({ products: list, catalogueSize: 12779, loadImages: noImages })
  // 1313 needs a canvas (Arabic), covered by the browser test.
  const latin = products.filter((p) => p.id !== 1313)

  it('refuses an empty selection', async () => {
    await expect(pdf([])).rejects.toThrow()
  })
  it.each([1, 2, 3, 19, 20, 21, 500])('leaves no empty page with %i products', async (n) => {
    const { doc, pages } = await pdf(latin.slice(0, n))
    const content = (doc.internal as unknown as { pages: string[][] }).pages.slice(1)
    expect(content).toHaveLength(pages)
    // Header and footer alone are three to five strings; real content has more.
    for (const page of content) expect(page.join('\n').match(/ Tj/g)!.length).toBeGreaterThan(5)
  })
  it('contains exactly the selected products', async () => {
    const chosen = [latin[4000], latin[2], latin[12000]]
    const { doc } = await pdf(chosen)
    const text = doc.output()
    expect(text.match(/\(N° \d+\)/g)).toHaveLength(3)
    for (const p of chosen) expect(text).toContain(`(N° ${p.id})`)
  })
  it('stops when cancelled', async () => {
    await expect(buildPdf({ products: latin.slice(0, 99), catalogueSize: 1, loadImages: noImages, signal: AbortSignal.abort() })).rejects.toThrow()
  })
})
