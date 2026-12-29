import { STORAGE_KEYS } from '../constants'
import type { LibraryEntry } from '../types'

function loadList(key: string): LibraryEntry[] {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is LibraryEntry => {
      if (!item || typeof item !== 'object') return false
      const entry = item as Record<string, unknown>
      return typeof entry.id === 'string' && typeof entry.sourceText === 'string'
    })
  } catch {
    return []
  }
}

function saveList(key: string, items: LibraryEntry[]): void {
  localStorage.setItem(key, JSON.stringify(items.slice(0, 200)))
}

export function loadHistory(): LibraryEntry[] {
  return loadList(STORAGE_KEYS.history)
}

export function saveHistory(items: LibraryEntry[]): void {
  saveList(STORAGE_KEYS.history, items)
}

export function loadFavorites(): LibraryEntry[] {
  return loadList(STORAGE_KEYS.favorites)
}

export function saveFavorites(items: LibraryEntry[]): void {
  saveList(STORAGE_KEYS.favorites, items)
}
