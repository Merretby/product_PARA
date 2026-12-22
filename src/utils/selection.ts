import { useSyncExternalStore } from 'react'

const KEY = 'paramazar.selection.v1'

function read(): Set<number> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return new Set(Array.isArray(value) ? value.filter((v): v is number => Number.isInteger(v)) : [])
  } catch {
    return new Set()
  }
}

let current: ReadonlySet<number> = read()
let saved = true
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function commit(next: Set<number>) {
  current = next
  try {
    localStorage.setItem(KEY, JSON.stringify([...next].sort((a, b) => a - b)))
    saved = true
  } catch {
    saved = false // private mode or full storage: keep working, and warn
  }
  emit()
}

export function toggleSelection(id: number) {
  const next = new Set(current)
  if (!next.delete(id)) next.add(id)
  commit(next)
}

export const clearSelection = () => commit(new Set())

/** Drop saved numbers that are not in the catalogue, so every count agrees. */
export function pruneSelection(exists: (id: number) => boolean) {
  const next = new Set([...current].filter(exists))
  if (next.size !== current.size) commit(next)
}

export const getSelection = () => current

if (typeof window !== 'undefined') {
  // Keep two open tabs in step, so one cannot overwrite the other.
  window.addEventListener('storage', (e) => {
    if (e.key === KEY || e.key === null) {
      current = read()
      emit()
    }
  })
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

export const useSelection = () => useSyncExternalStore(subscribe, getSelection)
export const useIsSaved = () => useSyncExternalStore(subscribe, () => saved)
