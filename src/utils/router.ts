import { useSyncExternalStore } from 'react'

export type Route = 'accueil' | 'catalogue' | 'selection' | 'terminer'
const routes: Route[] = ['accueil', 'catalogue', 'selection', 'terminer']

const read = (): Route => {
  const name = location.hash.replace(/^#\/?/, '') as Route
  return routes.includes(name) ? name : 'accueil'
}
const subscribe = (l: () => void) => {
  window.addEventListener('hashchange', l)
  return () => window.removeEventListener('hashchange', l)
}
export const useRoute = () => useSyncExternalStore(subscribe, read)
export const href = (r: Route) => `#/${r}`
