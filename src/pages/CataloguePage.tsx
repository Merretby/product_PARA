import { useDeferredValue, useMemo, useRef } from 'react'
import { FilterPanel } from '../components/FilterPanel'
import { Pagination } from '../components/Pagination'
import { ProductCard } from '../components/ProductCard'
import type { Catalogue, Filters } from '../types'
import { defaultFilters, filterProducts, PAGE_SIZE } from '../utils/catalogue'
import { formatCount, plural } from '../utils/format'

interface Props {
  catalogue: Catalogue
  selected: ReadonlySet<number>
  filters: Filters
  onFilters: (f: Filters) => void
}

const NONE: ReadonlySet<number> = new Set()

export function CataloguePage({ catalogue, selected, filters, onFilters }: Props) {
  const top = useRef<HTMLDivElement>(null)
  const query = useDeferredValue(filters.query)
  const { category, brand, onlySelected, onlyWithoutImage, sort } = filters
  // Ticking a product must not re-run the search unless the list depends on it.
  const relevant = onlySelected ? selected : NONE
  const list = useMemo(
    () => filterProducts(catalogue.products, { query, category, brand, onlySelected, onlyWithoutImage, sort, page: 1 }, relevant),
    [catalogue, query, category, brand, onlySelected, onlyWithoutImage, sort, relevant],
  )
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
  const page = Math.min(filters.page, pages)
  const start = (page - 1) * PAGE_SIZE
  const visible = list.slice(start, start + PAGE_SIZE)
  const filtered = Boolean(filters.query || category || brand || onlySelected || onlyWithoutImage)

  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 sm:px-6">
      <h1 className="pt-6 font-display text-3xl text-forest">Catalogue</h1>
      <p className="mt-1 text-muted">Appuyez sur « Supprimer » pour les produits à retirer. Les autres sont gardés.</p>
      <div ref={top} className="mt-3" />
      <FilterPanel catalogue={catalogue} filters={filters} onChange={(patch) => onFilters({ ...filters, page: 1, ...patch })} />
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 text-sm text-muted">
        <p role="status">
          {plural(list.length, 'produit')}
          {pages > 1 && ` · page ${formatCount(page)} sur ${formatCount(pages)}`}
        </p>
        {filtered && (
          <button className="min-h-11 font-semibold text-forest underline underline-offset-4" onClick={() => onFilters({ ...defaultFilters, sort })}>
            Effacer les filtres
          </button>
        )}
      </div>
      {visible.length ? (
        <div className="mt-1 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
          {visible.map((p) => <ProductCard key={p.id} product={p} selected={selected.has(p.id)} />)}
        </div>
      ) : (
        <div className="py-20 text-center">
          <p className="font-display text-2xl text-forest">Aucun produit trouvé</p>
          <p className="mt-2 text-muted">
            {onlySelected && !selected.size ? "Vous n'avez encore sélectionné aucun produit." : 'Essayez un autre mot ou effacez les filtres.'}
          </p>
        </div>
      )}
      <Pagination page={page} pages={pages} onPage={(p) => {
        onFilters({ ...filters, page: p })
        top.current?.scrollIntoView()
      }} />
    </div>
  )
}
