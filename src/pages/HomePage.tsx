import { ProductImage } from '../components/ProductImage'
import type { Catalogue } from '../types'
import { formatCount, formatShare } from '../utils/format'
import { href } from '../utils/router'

const SHOWCASE = [3510, 1030, 7625, 2037, 6346, 6350]

export function HomePage({ catalogue, count }: { catalogue: Catalogue; count: number }) {
  const total = catalogue.products.length
  const stats = [
    [formatCount(total), 'produits'],
    [formatCount(catalogue.categories.length), 'rubriques'],
    [formatCount(count), 'à supprimer'],
  ]
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-16">
      <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div>
          <p className="font-display text-lg text-gold">PARAMAZAR BY HASNA</p>
          <h1 className="mt-3 font-display text-4xl leading-tight text-balance text-forest sm:text-5xl">Catalogue de sélection des produits</h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
            Parcourez notre catalogue et sélectionnez les produits que vous souhaitez retirer de votre boutique en ligne.
          </p>
          <a href={href('catalogue')} className="btn btn-primary mt-8 min-h-14 px-8 text-lg max-sm:w-full">
            {count ? 'Continuer la sélection' : 'Commencer la sélection'}
          </a>
          <dl className="mt-10 grid grid-cols-3 divide-x divide-line border-y border-line py-5">
            {stats.map(([value, label], i) => (
              <div key={label} className={`flex flex-col-reverse ${i ? 'pl-4 sm:pl-6' : ''}`}>
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="text-2xl font-semibold text-forest tabular-nums sm:text-3xl">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5">
            <div className="flex justify-between gap-4 text-sm text-muted">
              <span>Progression de la sélection</span>
              <span>{formatShare(count, total)} du catalogue</span>
            </div>
            <progress className="sr-only" value={count} max={total}>{formatShare(count, total)}</progress>
            <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full bg-gold" style={{ width: count ? `max(6px, ${(count / total) * 100}%)` : 0 }} />
            </div>
          </div>
        </div>
        <div aria-hidden="true" className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-line bg-line max-lg:hidden">
          {SHOWCASE.map((id) => catalogue.byId.get(id)).map((p) => p && (
            <div key={p.id} className="bg-white p-5"><ProductImage product={p} className="aspect-square w-full" /></div>
          ))}
        </div>
      </div>
      <section className="mt-14 border-t border-line pt-10 lg:mt-20">
        <h2 className="font-display text-2xl text-forest">Comment ça marche</h2>
        <ol className="mt-6 grid gap-6 sm:grid-cols-3 sm:gap-10">
          {[
            ['Choisissez', 'Appuyez sur « Supprimer » sous chaque produit à retirer. Tous les autres sont gardés automatiquement.'],
            ['Faites une pause si besoin', 'Votre sélection est enregistrée sur cet appareil. Revenez avec le même navigateur pour continuer.'],
            ['Envoyez votre PDF', 'Terminez la sélection, téléchargez le PDF et envoyez-le à notre équipe.'],
          ].map(([title, text], i) => (
            <li key={title}>
              <h3 className="font-semibold">{i + 1}. {title}</h3>
              <p className="mt-1.5 leading-relaxed text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
