import type { Prediction, SkeletonSample } from '../types'

/**
 * 3-layer self-learning for the live k-NN recognizer:
 *  1. automatic pseudo-labeled samples (source: 'auto')
 *  2. chess-style move transition memory (bigram counts prev -> next)
 *  3. safety helpers: auto samples are always distinguishable from manual ones
 *
 * The existing SkeletonSample.source field records the capture origin
 * ('camera' | 'demo' | ...). Auto-learned samples use the new origin 'auto';
 * every other origin counts as manual/user data and is never deleted here.
 */

export const SELF_LEARNING_ENABLED_KEY = 'engelsiz.selfLearningEnabled'
export const SIGN_TRANSITIONS_KEY = 'engelsiz.signTransitions'
export const SELF_LEARNING_EVENT = 'engelsiz-self-learning-changed'

export const AUTO_SAMPLE_MIN_CONFIDENCE = 0.88
export const AUTO_SAMPLE_PER_LABEL_INTERVAL_MS = 4000
export const AUTO_SAMPLE_PER_LABEL_CAP = 25

export type TransitionTable = Record<string, Record<string, number>>

export function isAutoSample(sample: Pick<SkeletonSample, 'source'>): boolean {
  return sample.source === 'auto'
}

export function isManualSample(sample: Pick<SkeletonSample, 'source'>): boolean {
  return sample.source !== 'auto'
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage
  } catch {
    return null
  }
}

export function loadSelfLearningEnabled(): boolean {
  const raw = storage()?.getItem(SELF_LEARNING_ENABLED_KEY)
  if (raw === null || raw === undefined) return true
  return raw === '1' || raw === 'true'
}

export function saveSelfLearningEnabled(enabled: boolean): void {
  storage()?.setItem(SELF_LEARNING_ENABLED_KEY, enabled ? '1' : '0')
  notifySelfLearningChanged()
}

export function notifySelfLearningChanged(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(SELF_LEARNING_EVENT))
}

export function loadTransitions(): TransitionTable {
  try {
    const raw = storage()?.getItem(SIGN_TRANSITIONS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const table: TransitionTable = {}
    for (const [prev, nexts] of Object.entries(parsed as Record<string, unknown>)) {
      if (!nexts || typeof nexts !== 'object') continue
      const row: Record<string, number> = {}
      for (const [next, count] of Object.entries(nexts as Record<string, unknown>)) {
        if (typeof count === 'number' && Number.isFinite(count) && count > 0) row[next] = Math.floor(count)
      }
      if (Object.keys(row).length > 0) table[prev] = row
    }
    return table
  } catch {
    return {}
  }
}

export function saveTransitions(table: TransitionTable): void {
  try {
    storage()?.setItem(SIGN_TRANSITIONS_KEY, JSON.stringify(table))
  } catch {
    // Storage full or unavailable: transitions are best-effort.
  }
}

export function clearTransitions(): void {
  storage()?.removeItem(SIGN_TRANSITIONS_KEY)
}

export function recordTransition(table: TransitionTable, prev: string, next: string): TransitionTable {
  if (!prev || !next) return table
  const row = { ...(table[prev] ?? {}) }
  row[next] = (row[next] ?? 0) + 1
  return { ...table, [prev]: row }
}

/** Number of distinct prev -> next moves that were observed. */
export function countTransitions(table: TransitionTable): number {
  return Object.values(table).reduce((sum, row) => sum + Object.keys(row).length, 0)
}

export function transitionProbability(table: TransitionTable, prev: string, next: string): { p: number; count: number } {
  const row = table[prev]
  if (!row) return { p: 0, count: 0 }
  const total = Object.values(row).reduce((sum, value) => sum + value, 0)
  const count = row[next] ?? 0
  return { p: total > 0 ? count / total : 0, count }
}

const MAX_TRANSITION_BOOST = 0.12
const UNCERTAIN_GAP = 0.15
const UNCERTAIN_TOP = 0.82
const STRONG_VISUAL = 0.85
const MIN_TRANSITION_COUNT = 2

/**
 * Layer 2: gently boost candidates that often follow prevSign, only when the
 * visual prediction is uncertain, and never override a strong visual match.
 */
export function applyTransitionBoost(prediction: Prediction, prevSign: string, table: TransitionTable): Prediction {
  const scores = prediction.scores
  if (!prevSign || scores.length < 2 || !table[prevSign]) return prediction
  const sorted = [...scores].sort((a, b) => b.score - a.score)
  const top1 = sorted[0]!
  const top2 = sorted[1]!
  if (top1.score >= STRONG_VISUAL) return prediction
  const uncertain = top1.score - top2.score < UNCERTAIN_GAP || top1.score < UNCERTAIN_TOP
  if (!uncertain) return prediction

  let changed = false
  const boosted = scores.map((entry) => {
    const { p, count } = transitionProbability(table, prevSign, entry.label)
    if (count < MIN_TRANSITION_COUNT || p <= 0) return entry
    changed = true
    return { label: entry.label, score: entry.score + Math.min(MAX_TRANSITION_BOOST, MAX_TRANSITION_BOOST * p) }
  })
  if (!changed) return prediction
  const best = [...boosted].sort((a, b) => b.score - a.score)[0]!
  return {
    ...prediction,
    label: best.label,
    confidence: Math.min(1, best.score),
    scores: boosted,
  }
}

export function countAutoSamples(samples: SkeletonSample[]): number {
  return samples.filter(isAutoSample).length
}

/** Oldest auto samples (by createdAt) of a label that exceed the per-label cap. */
export function autoSamplesOverCap(samples: SkeletonSample[], label: string, cap = AUTO_SAMPLE_PER_LABEL_CAP): SkeletonSample[] {
  const autos = samples
    .filter((sample) => isAutoSample(sample) && sample.label === label)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  return autos.length > cap ? autos.slice(0, autos.length - cap) : []
}

/** Recent auto samples (newest first) for a mispredicted label. */
export function recentAutoSamplesForLabel(samples: SkeletonSample[], label: string, limit = 5): SkeletonSample[] {
  return samples
    .filter((sample) => isAutoSample(sample) && sample.label === label)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit)
}
