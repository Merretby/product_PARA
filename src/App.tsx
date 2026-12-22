import { useEffect, useMemo, useState } from 'react'
import { Header } from './components/Header'
import { SelectionBar } from './components/SelectionBar'
import { CataloguePage } from './pages/CataloguePage'
import { FinishPage } from './pages/FinishPage'
import { HomePage } from './pages/HomePage'
import { SelectionPage } from './pages/SelectionPage'
import type { Catalogue, Filters } from './types'
import { defaultFilters, loadCatalogue } from './utils/catalogue'
import { useRoute } from './utils/router'
import { pruneSelection, useIsSaved, useSelection } from './utils/selection'

export function App() {
  const route = useRoute()
  const selected = useSelection()
  const isSaved = useIsSaved()
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [filters, setFilters] = useState<Filters>(defaultFilters)
  // Selection contained in the last generated PDF, to tell when it is out of date.
  const [pdfOf, setPdfOf] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    setFailed(false)
    loadCatalogue().then(
      (c) => {
        if (!live) return
        pruneSelection((id) => c.byId.has(id))
        setCatalogue(c)
      },
      () => live && setFailed(true),
    )
    return () => { live = false }
  }, [attempt])

  useEffect(() => {
    window.scrollTo(0, 0) // braces matter: recent Chrome returns a promise here
  }, [route])

  const chosen = useMemo(
    () => (catalogue ? catalogue.products.filter((p) => selected.has(p.id)) : []),
    [catalogue, selected],
  )

  return (
    <div className="flex min-h-dvh flex-col">
      <Header route={route} count={selected.size} />
      {!isSaved && (
        <p role="alert" className="bg-clay-soft px-4 py-2.5 text-center text-sm text-clay">
          Votre navigateur bloque l'enregistrement. Générez votre PDF avant de fermer cette page.
        </p>
      )}
      <main className="flex-1">
        {failed ? (
          <div className="mx-auto max-w-md px-4 py-24 text-center">
            <h1 className="font-display text-2xl text-forest">Le catalogue n'a pas pu être chargé</h1>
            <p className="mt-2 text-muted">Vérifiez votre connexion internet, puis réessayez. Votre sélection est conservée.</p>
            <button className="btn btn-primary mt-6" onClick={() => setAttempt((n) => n + 1)}>Réessayer</button>
          </div>
        ) : !catalogue ? (
          <p role="status" className="px-4 py-24 text-center text-muted">Chargement du catalogue…</p>
        ) : route === 'catalogue' ? (
          <CataloguePage catalogue={catalogue} selected={selected} filters={filters} onFilters={setFilters} />
        ) : route === 'selection' ? (
          <SelectionPage products={chosen} />
        ) : route === 'terminer' ? (
          <FinishPage products={chosen} total={catalogue.products.length} pdfOf={pdfOf} onGenerated={setPdfOf} />
        ) : (
          <HomePage catalogue={catalogue} count={selected.size} />
        )}
      </main>
      {catalogue && (route === 'catalogue' || route === 'selection') && <SelectionBar route={route} count={selected.size} />}
    </div>
  )
}
