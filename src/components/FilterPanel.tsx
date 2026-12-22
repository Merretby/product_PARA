import { useState } from 'react'
import type { Catalogue, Filters, Sort } from '../types'
import { formatCount } from '../utils/format'

interface Props { catalogue: Catalogue; filters: Filters; onChange: (patch: Partial<Filters>) => void }

export function FilterPanel({ catalogue, filters, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const active = [filters.category, filters.brand, filters.onlySelected, filters.onlyWithoutImage].filter(Boolean).length
  const toggle = (key: 'onlySelected' | 'onlyWithoutImage', label: string) => (
    <label className={`flex h-12 cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 text-[0.95rem] ${filters[key] ? 'border-forest bg-sage text-forest' : 'border-line hover:border-forest/40'}`}>
      <input type="checkbox" className="size-4.5 accent-forest" checked={filters[key]} onChange={(e) => onChange({ [key]: e.target.checked })} />
      {label}
    </label>
  )
  return (
    <>
      {/* Only the search stays pinned while scrolling. */}
      <div className="sticky top-0 z-20 -mx-4 bg-white px-4 py-3 sm:-mx-6 sm:px-6">
        <div className="flex gap-2">
          <input
            type="search" className="field" value={filters.query} placeholder="Nom, marque ou numéro"
            aria-label="Rechercher par nom, marque ou numéro" autoComplete="off" enterKeyHint="search"
            onChange={(e) => onChange({ query: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
          <button type="button" className="btn btn-secondary shrink-0 px-4 whitespace-nowrap lg:hidden" aria-expanded={open} aria-controls="filtres" onClick={() => setOpen(!open)}>
            Filtres{active > 0 && ` (${active})`}
          </button>
        </div>
      </div>
      <div id="filtres" className={`gap-2 pb-3 sm:grid-cols-2 lg:grid lg:grid-cols-[1.4fr_1.2fr_1.1fr_auto_auto] ${open ? 'grid' : 'hidden'}`}>
        <select className="field" aria-label="Rubrique" value={filters.category} onChange={(e) => onChange({ category: e.target.value })}>
          <option value="">Toutes les rubriques</option>
          {catalogue.categories.map((c) => <option key={c.id} value={c.name}>{c.name} ({formatCount(c.count)})</option>)}
        </select>
        <select className="field" aria-label="Marque" value={filters.brand} onChange={(e) => onChange({ brand: e.target.value })}>
          <option value="">Toutes les marques</option>
          {catalogue.brands.map((b) => <option key={b.name} value={b.name}>{b.name} ({formatCount(b.count)})</option>)}
        </select>
        <select className="field" aria-label="Trier" value={filters.sort} onChange={(e) => onChange({ sort: e.target.value as Sort })}>
          <option value="number">Trier par numéro</option>
          <option value="az">Nom, de A à Z</option>
          <option value="za">Nom, de Z à A</option>
          <option value="price-asc">Prix croissant</option>
          <option value="price-desc">Prix décroissant</option>
        </select>
        {toggle('onlySelected', 'Sélectionnés')}
        {toggle('onlyWithoutImage', 'Sans photo')}
      </div>
    </>
  )
}
