import { DEFAULT_SETTINGS, STARTER_LABELS, STORAGE_KEYS } from '../constants'
import type { AppSettings, FeedbackStats, SkeletonSample } from '../types'

const DB_NAME = 'engelsiz-iletisim'
const DB_VERSION = 1
const SAMPLE_STORE = 'samples'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(SAMPLE_STORE)) {
        db.createObjectStore(SAMPLE_STORE, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB açılamadı'))
  })
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB isteği başarısız'))
  })
}

export async function loadSamples(): Promise<SkeletonSample[]> {
  const db = await openDb()
  const tx = db.transaction(SAMPLE_STORE, 'readonly')
  const samples = await requestToPromise(tx.objectStore(SAMPLE_STORE).getAll())
  db.close()
  return samples as SkeletonSample[]
}

export async function saveSample(sample: SkeletonSample): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(SAMPLE_STORE, 'readwrite')
  await requestToPromise(tx.objectStore(SAMPLE_STORE).put(sample))
  db.close()
}

export async function saveSamples(samples: SkeletonSample[]): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(SAMPLE_STORE, 'readwrite')
  const store = tx.objectStore(SAMPLE_STORE)
  for (const sample of samples) store.put(sample)
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('Örnekler kaydedilemedi'))
  })
  db.close()
}

export async function deleteSample(id: string): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(SAMPLE_STORE, 'readwrite')
  await requestToPromise(tx.objectStore(SAMPLE_STORE).delete(id))
  db.close()
}

export async function replaceSamples(samples: SkeletonSample[]): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(SAMPLE_STORE, 'readwrite')
  const store = tx.objectStore(SAMPLE_STORE)
  store.clear()
  for (const sample of samples) store.put(sample)
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('Veri seti yazılamadı'))
  })
  db.close()
}

export function loadLabels(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.labels)
    if (!raw) return [...STARTER_LABELS]
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return [...STARTER_LABELS]
    const labels = parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    return labels.length > 0 ? labels : [...STARTER_LABELS]
  } catch {
    return [...STARTER_LABELS]
  }
}

export function saveLabels(labels: string[]): void {
  localStorage.setItem(STORAGE_KEYS.labels, JSON.stringify(labels))
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.settings)
    if (!raw) return { ...DEFAULT_SETTINGS }
    const parsed = { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) }
    if (parsed.targetLang !== 'TR' && parsed.targetLang !== 'EN') parsed.targetLang = 'EN'
    return parsed
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(settings: AppSettings): void {
  localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings))
}

export function loadFeedbackStats(): FeedbackStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.feedback)
    if (!raw) return { correct: 0, wrong: 0, retrains: 0 }
    return { correct: 0, wrong: 0, retrains: 0, ...(JSON.parse(raw) as Partial<FeedbackStats>) }
  } catch {
    return { correct: 0, wrong: 0, retrains: 0 }
  }
}

export function saveFeedbackStats(stats: FeedbackStats): void {
  localStorage.setItem(STORAGE_KEYS.feedback, JSON.stringify(stats))
}

export function wasSeeded(): boolean {
  return localStorage.getItem(STORAGE_KEYS.seeded) === '3'
}

export function markSeeded(): void {
  localStorage.setItem(STORAGE_KEYS.seeded, '3')
}
