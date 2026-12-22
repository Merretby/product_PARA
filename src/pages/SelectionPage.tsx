import { useRef, useState } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Pagination } from '../components/Pagination'
import { ProductImage } from '../components/ProductImage'
import type { Product } from '../types'
import { formatPrice, plural } from '../utils/format'
import { href } from '../utils/router'
import { clearSelection, toggleSelection } from '../utils/selection'

const PER_PAGE = 60

export function SelectionPage({ products }: { products: Product[] }) {
  const top = useRef<HTMLDivElement>(null)
  const [wanted, setPage] = useState(1)
  const [confirming, setConfirming] = useState(false)
  const pages = Math.max(1, Math.ceil(products.length / PER_PAGE))
  const page = Math.min(wanted, pages)
  // Catalogue order already keeps each category together.
  const groups: [string, Product[]][] = []
  for (const p of products.slice((page - 1) * PER_PAGE, page * PER_PAGE)) {
    if (groups.at(-1)?.[0] === p.category) groups.at(-1)![1].push(p)
    else groups.push([p.category, [p]])
  }

  return (
    <div ref={top} className="mx-auto max-w-4xl px-4 pt-6 pb-12 sm:px-6">
      <h1 className="font-display text-3xl text-forest">Ma sélection</h1>
      {products.length === 0 ? (
        <div className="py-20 text-center">
          <p className="text-lg text-muted">Aucun produit à supprimer pour le moment.</p>
          <a href={href('catalogue')} className="btn btn-primary mt-6">Parcourir le catalogue</a>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <p className="text-muted">{plural(products.length, 'produit')} à supprimer de la boutique</p>
            <button className="min-h-11 font-semibold text-clay underline underline-offset-4" onClick={() => setConfirming(true)}>Tout effacer</button>
          </div>
          {groups.map(([category, items]) => (
            <section key={category} className="mt-6">
              <h2 className="border-b border-gold pb-2 font-display text-xl text-forest">{category}</h2>
              <ul className="divide-y divide-line">
                {items.map((p) => (
                  <li key={p.id} data-id={p.id} className="flex items-center gap-3 py-3 sm:gap-4">
                    <ProductImage product={p} className="size-16 shrink-0 sm:size-20" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-forest">N° {p.id}</p>
                      <p className="text-sm leading-snug font-medium break-words sm:text-base">{p.name}</p>
                      <p className="mt-0.5 text-sm text-muted tabular-nums">{formatPrice(p.price)}</p>
                    </div>
                    <button className="btn btn-secondary min-h-11 px-3 text-sm sm:px-4" aria-label={`Garder ce produit, retirer de la liste : ${p.name}`} onClick={() => toggleSelection(p.id)}>
                      Retirer
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <Pagination page={page} pages={pages} onPage={(p) => { setPage(p); top.current?.scrollIntoView() }} />
        </>
      )}
      {confirming && (
        <ConfirmDialog
          title="Effacer toute la sélection ?"
          text={`${plural(products.length, 'produit sera retiré', 'produits seront retirés')} de votre liste de suppression. Cette action est définitive.`}
          confirm="Tout effacer"
          onConfirm={clearSelection}
          onClose={() => setConfirming(false)}
        />
      )}
    </div>
  )
}
