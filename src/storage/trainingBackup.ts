import type { SkeletonSample } from '../types'
import type { TransitionTable } from '../ml/selfLearning'

/**
 * Training data persistence helpers:
 *  - ask the browser for persistent storage (protects IndexedDB from eviction)
 *  - keep a localStorage mirror backup of user training data
 *  - export / import a single .json backup file
 */

export const TRAINING_BACKUP_KEY = 'engelsiz.trainingBackup.v1'
export const TRAINING_BACKUP_FORMAT = 'atlas-connect-training-backup'

export type TrainingBackup = {
  format: typeof TRAINING_BACKUP_FORMAT
  version: 1
  savedAt: string
  labels: string[]
  samples: SkeletonSample[]
  modelMeta: unknown | null
  signTransitions: TransitionTable
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    const storage = navigator.storage
    if (!storage?.persist) return false
    if (storage.persisted && (await storage.persisted())) return true
    return await storage.persist()
  } catch {
    return false
  }
}

function isSample(value: unknown): value is SkeletonSample {
  if (!value || typeof value !== 'object') return false
  const s = value as Partial<SkeletonSample>
  return typeof s.id === 'string' && typeof s.label === 'string' && Array.isArray(s.frames)
}

export function parseTrainingBackup(raw: unknown): TrainingBackup | null {
  try {
    const data = typeof raw === 'string' ? (JSON.parse(raw) as unknown) : raw
    if (!data || typeof data !== 'object') return null
    const obj = data as Record<string, unknown>
    // Accept our backup files and the app's older dataset export (version 1 with samples).
    const hasSamples = Array.isArray(obj.samples)
    if (!hasSamples) return null
    const samples = (obj.samples as unknown[]).filter(isSample)
    const labels = Array.isArray(obj.labels)
      ? (obj.labels as unknown[]).filter((l): l is string => typeof l === 'string' && l.trim().length > 0)
      : []
    const transitions =
      obj.signTransitions && typeof obj.signTransitions === 'object' && !Array.isArray(obj.signTransitions)
        ? (obj.signTransitions as TransitionTable)
        : {}
    return {
      format: TRAINING_BACKUP_FORMAT,
      version: 1,
      savedAt: typeof obj.savedAt === 'string' ? obj.savedAt : typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      labels,
      samples,
      modelMeta: obj.modelMeta ?? null,
      signTransitions: transitions,
    }
  } catch {
    return null
  }
}

export function buildTrainingBackup(input: {
  labels: string[]
  samples: SkeletonSample[]
  modelMeta: unknown | null
  signTransitions: TransitionTable
}): TrainingBackup {
  return {
    format: TRAINING_BACKUP_FORMAT,
    version: 1,
    savedAt: new Date().toISOString(),
    labels: [...input.labels],
    samples: input.samples.filter((sample) => sample.source !== 'synthetic-seed'),
    modelMeta: input.modelMeta ?? null,
    signTransitions: input.signTransitions ?? {},
  }
}

export function loadTrainingBackup(): TrainingBackup | null {
  try {
    const raw = localStorage.getItem(TRAINING_BACKUP_KEY)
    if (!raw) return null
    return parseTrainingBackup(raw)
  } catch {
    return null
  }
}

function roundDeep(value: unknown): unknown {
  if (typeof value === 'number') return Math.round(value * 10000) / 10000
  if (Array.isArray(value)) return value.map(roundDeep)
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = roundDeep(v)
    return out
  }
  return value
}

/** Write the mirror backup. Never throws; falls back to rounded coordinates if quota is exceeded. */
export function saveTrainingBackup(backup: TrainingBackup): boolean {
  try {
    localStorage.setItem(TRAINING_BACKUP_KEY, JSON.stringify(backup))
    return true
  } catch {
    try {
      localStorage.setItem(TRAINING_BACKUP_KEY, JSON.stringify(roundDeep(backup)))
      return true
    } catch {
      return false
    }
  }
}

export function backupFileName(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp =
    date.getFullYear() +
    pad(date.getMonth() + 1) +
    pad(date.getDate()) +
    '-' +
    pad(date.getHours()) +
    pad(date.getMinutes())
  return 'atlas-connect-egitim-yedek-' + stamp + '.json'
}

export function downloadTrainingBackup(backup: TrainingBackup): void {
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = backupFileName()
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function mergeTransitions(base: TransitionTable, incoming: TransitionTable): TransitionTable {
  const out: TransitionTable = {}
  for (const [prev, row] of Object.entries(base)) out[prev] = { ...row }
  for (const [prev, row] of Object.entries(incoming)) {
    const target = (out[prev] ??= {})
    for (const [next, count] of Object.entries(row)) {
      if (typeof count === 'number' && Number.isFinite(count) && count > 0) {
        target[next] = Math.max(target[next] ?? 0, Math.floor(count))
      }
    }
  }
  return out
}
