import { formatCount } from '../utils/format'
import { href, type Route } from '../utils/router'

/** Always-visible count and next step. */
export function SelectionBar({ route, count }: { route: Route; count: number }) {
  return (
    <div className="sticky bottom-0 z-20 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <p aria-live="polite" className="leading-tight">
          <strong className="text-lg tabular-nums">{formatCount(count)}</strong>{' '}
          <span className="text-sm text-muted sm:text-base">à supprimer</span>
        </p>
        <div className="flex gap-2">
          {route === 'catalogue'
            ? <a href={href('selection')} className="btn btn-secondary max-sm:hidden">Voir ma sélection</a>
            : <a href={href('catalogue')} className="btn btn-secondary max-sm:hidden">Retour au catalogue</a>}
          <a href={href('terminer')} className="btn btn-primary max-sm:px-4 max-sm:text-[0.95rem]">Terminer la sélection</a>
        </div>
      </div>
    </div>
  )
}
