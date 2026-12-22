import { useEffect, useRef, useState } from 'react'
import type { Product } from '../types'
import { formatCount, plural } from '../utils/format'
import { href } from '../utils/router'

type State =
  | { kind: 'idle' }
  | { kind: 'working'; done: number }
  | { kind: 'done'; pages: number; failedImages: number }
  | { kind: 'error' }

interface Props { products: Product[]; total: number; pdfOf: string | null; onGenerated: (key: string) => void }

export function FinishPage({ products, total, pdfOf, onGenerated }: Props) {
  const [state, setState] = useState<State>({ kind: 'idle' })
  const job = useRef<AbortController | null>(null)
  useEffect(() => () => job.current?.abort(), [])

  const count = products.length
  const key = products.map((p) => p.id).join()
  const outdated = pdfOf !== null && pdfOf !== key
  const working = state.kind === 'working'

  async function generate() {
    const controller = new AbortController()
    job.current = controller
    setState({ kind: 'working', done: 0 })
    try {
      const { downloadPdf } = await import('../utils/pdf')
      const result = await downloadPdf({
        products, catalogueSize: total, signal: controller.signal,
        onProgress: (done) => setState({ kind: 'working', done }),
      })
      setState({ kind: 'done', ...result })
      onGenerated(key)
    } catch (e) {
      if (!controller.signal.aborted) console.error(e)
      setState({ kind: controller.signal.aborted ? 'idle' : 'error' })
    }
  }

  if (!count) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-3xl text-forest">Votre sélection est vide</h1>
        <p className="mt-3 text-lg text-muted">Choisissez au moins un produit à supprimer pour générer votre PDF.</p>
        <a href={href('catalogue')} className="btn btn-primary mt-8">Parcourir le catalogue</a>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-16">
      <h1 className="font-display text-4xl text-forest sm:text-5xl">Votre sélection est prête !</h1>
      <p className="mt-4 text-lg leading-relaxed text-muted">
        Merci d'avoir effectué votre sélection. Téléchargez votre PDF et envoyez-le à notre équipe.
      </p>
      <dl className="mt-8 divide-y divide-line border-y border-line text-lg">
        {([['Produits dans le catalogue', total, ''], ['Produits à supprimer', count, 'text-clay'], ['Produits à garder', total - count, 'text-forest']] as const).map(([label, n, color]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 py-4">
            <dt>{label}</dt>
            <dd className={`text-2xl font-semibold tabular-nums ${color}`}>{formatCount(n)}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-8" aria-live="polite">
        {state.kind === 'done' && !outdated && (
          <p className="mb-4 rounded-xl bg-sage px-4 py-3 text-forest">
            Votre PDF est téléchargé ({plural(state.pages, 'page')}). Vous le trouverez dans vos téléchargements.
            {state.failedImages > 0 && ` ${plural(state.failedImages, "photo n'a pas pu être chargée", "photos n'ont pas pu être chargées")} ; vérifiez votre connexion et générez-le à nouveau.`}
          </p>
        )}
        {outdated && !working && (
          <p className="mb-4 rounded-xl bg-clay-soft px-4 py-3 text-clay">Votre sélection a changé depuis le dernier PDF. Générez-le à nouveau.</p>
        )}
        {state.kind === 'error' && (
          <p role="alert" className="mb-4 rounded-xl bg-clay-soft px-4 py-3 text-clay">
            Le PDF n'a pas pu être généré. Votre sélection est conservée ; réessayez, si possible depuis un ordinateur.
          </p>
        )}
      </div>

      {working ? (
        <div>
          <div className="flex items-center justify-between gap-4">
            <p>Préparation du PDF : {formatCount(state.done)} sur {formatCount(count)}</p>
            <button className="min-h-11 font-semibold text-clay underline underline-offset-4" onClick={() => job.current?.abort()}>Annuler</button>
          </div>
          <progress className="sr-only" value={state.done} max={count} />
          <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-line">
            <div className="h-full bg-forest" style={{ width: `${(state.done / count) * 100}%` }} />
          </div>
          <p className="mt-3 text-sm text-muted">Gardez cette page ouverte jusqu'au téléchargement.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row">
          <button className="btn btn-primary min-h-14 px-8 text-lg" onClick={generate}>
            {pdfOf === null ? 'Générer mon PDF' : 'Régénérer mon PDF'}
          </button>
          <a href={href('selection')} className="btn btn-secondary min-h-14">Modifier ma sélection</a>
        </div>
      )}
    </div>
  )
}
