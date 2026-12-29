import type { SkeletonSample } from '../types'
import { glossLabel } from './tidGloss'

function normalizeLabel(value: string): string {
  return value.trim().toLocaleLowerCase('tr-TR')
}

export function findStudioSample(samples: SkeletonSample[], gloss: string): SkeletonSample | null {
  const wanted = new Set([normalizeLabel(gloss), normalizeLabel(glossLabel(gloss))])
  const matches = samples.filter((sample) => wanted.has(normalizeLabel(sample.label)) && sample.frames.length > 0)
  if (matches.length === 0) return null

  const ranked = [...matches].sort((a, b) => {
    const aSeed = a.source === 'synthetic-seed' ? 1 : 0
    const bSeed = b.source === 'synthetic-seed' ? 1 : 0
    if (aSeed !== bSeed) return aSeed - bSeed
    const aSeq = a.kind === 'sequence' ? 0 : 1
    const bSeq = b.kind === 'sequence' ? 0 : 1
    if (aSeq !== bSeq) return aSeq - bSeq
    return b.createdAt.localeCompare(a.createdAt)
  })
  return ranked[0] ?? null
}
