export function Pagination({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null
  return (
    <nav aria-label="Pages" className="mt-8 flex items-center justify-center gap-2 sm:gap-4">
      <button className="btn btn-secondary max-sm:px-3" disabled={page <= 1} onClick={() => onPage(page - 1)}>Précédent</button>
      <label className="flex items-center gap-2 text-sm text-muted">
        Page
        <select className="field w-auto px-2" value={page} onChange={(e) => onPage(Number(e.target.value))}>
          {Array.from({ length: pages }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
        <span className="whitespace-nowrap">sur {pages}</span>
      </label>
      <button className="btn btn-secondary max-sm:px-3" disabled={page >= pages} onClick={() => onPage(page + 1)}>Suivant</button>
    </nav>
  )
}
