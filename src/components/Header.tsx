import { formatCount } from '../utils/format'
import { href, type Route } from '../utils/router'

export function Header({ route, count }: { route: Route; count: number }) {
  const link = (to: Route, label: string, badge?: number) => (
    <a
      href={href(to)}
      aria-current={route === to ? 'page' : undefined}
      className={`flex h-16 items-center gap-2 border-b-2 text-[0.95rem] font-medium ${
        route === to ? 'border-gold text-forest' : 'border-transparent text-muted hover:text-forest'}`}
    >
      {label}
      {badge !== undefined && badge > 0 && (
        <span className="rounded-full bg-clay px-2 py-0.5 text-xs font-semibold text-white tabular-nums">{formatCount(badge)}</span>
      )}
    </a>
  )
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-8 px-4 sm:px-6">
        <a href={href('accueil')} className="pt-3 font-display text-2xl text-forest sm:py-3">Paramazar by Hasna</a>
        <nav aria-label="Navigation principale" className="flex w-full gap-6 sm:w-auto sm:gap-8">
          {link('catalogue', 'Catalogue')}
          {link('selection', 'Ma sélection', count)}
          {link('terminer', 'Terminer')}
        </nav>
      </div>
    </header>
  )
}
