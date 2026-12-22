import { memo } from 'react'
import type { Product } from '../types'
import { formatPrice } from '../utils/format'
import { toggleSelection } from '../utils/selection'
import { ProductImage } from './ProductImage'

export const ProductCard = memo(function ProductCard({ product, selected }: { product: Product; selected: boolean }) {
  return (
    <article
      data-id={product.id}
      className={`flex flex-col rounded-2xl border p-3 transition-colors sm:p-4 ${
        selected ? 'border-clay bg-clay-soft ring-1 ring-clay' : 'border-line bg-white'}`}
    >
      <p className="text-sm font-semibold text-forest tabular-nums">N° {product.id}</p>
      <ProductImage product={product} className={`mx-auto my-2 aspect-square w-full max-w-44 mix-blend-multiply ${selected ? 'opacity-55' : ''}`} />
      <h3 className="text-sm leading-snug font-medium break-words">{product.name}</h3>
      <p className="mt-1 text-sm text-muted">{product.category}</p>
      <p className="mt-auto pt-3 text-base font-semibold tabular-nums">{formatPrice(product.price)}</p>
      <button
        type="button"
        aria-pressed={selected}
        aria-label={`${selected ? 'Sélectionné, annuler' : 'Supprimer'} : n° ${product.id} ${product.name}`}
        onClick={() => toggleSelection(product.id)}
        className={`mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border text-[0.95rem] font-semibold transition-colors ${
          selected ? 'border-clay bg-clay text-white' : 'border-clay/40 bg-white text-clay hover:border-clay hover:bg-clay-soft'}`}
      >
        {selected && (
          <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true"><path d="m3 8.5 3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
        )}
        {selected ? 'Sélectionné' : 'Supprimer'}
      </button>
    </article>
  )
})
