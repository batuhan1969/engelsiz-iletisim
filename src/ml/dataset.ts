import { yieldToUi } from '../device'
import type { DatasetFile, SkeletonSample } from '../types'
import { extractSequenceFeatures } from './features'

export type LabeledFeatures = {
  features: Float32Array
  label: string
  sampleId: string
}

export function samplesToFeatures(samples: SkeletonSample[]): LabeledFeatures[] {
  return samples
    .filter((sample) => sample.frames.length > 0 && sample.label.trim().length > 0)
    .map((sample) => ({
      features: extractSequenceFeatures(sample.frames),
      label: sample.label,
      sampleId: sample.id,
    }))
}

export async function samplesToFeaturesAsync(samples: SkeletonSample[]): Promise<LabeledFeatures[]> {
  const items: LabeledFeatures[] = []
  const usable = samples.filter((sample) => sample.frames.length > 0 && sample.label.trim().length > 0)
  for (let index = 0; index < usable.length; index += 1) {
    const sample = usable[index]
    items.push({
      features: extractSequenceFeatures(sample.frames),
      label: sample.label,
      sampleId: sample.id,
    })
    if (index % 8 === 7) await yieldToUi()
  }
  return items
}

export function uniqueLabels(samples: SkeletonSample[], extra: string[] = []): string[] {
  const labels = new Set<string>(extra)
  for (const sample of samples) labels.add(sample.label)
  return [...labels]
}

export function countByLabel(samples: SkeletonSample[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const sample of samples) {
    counts[sample.label] = (counts[sample.label] ?? 0) + 1
  }
  return counts
}

/** Camera, video, import, demo, and feedback samples. Synthetic seeds are excluded. */
export function countRecordedByLabel(samples: SkeletonSample[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const sample of samples) {
    if (sample.source === 'synthetic-seed') continue
    counts[sample.label] = (counts[sample.label] ?? 0) + 1
  }
  return counts
}

export function buildDatasetFile(
  labels: string[],
  samples: SkeletonSample[],
  name = 'tid-iskelet-veriseti',
): DatasetFile {
  return {
    version: 1,
    language: 'tr',
    name,
    exportedAt: new Date().toISOString(),
    labels,
    samples,
  }
}

function isLandmark(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false
  const point = value as Record<string, unknown>
  return typeof point.x === 'number' && typeof point.y === 'number'
}

function isSample(value: unknown): value is SkeletonSample {
  if (!value || typeof value !== 'object') return false
  const sample = value as Record<string, unknown>
  if (typeof sample.id !== 'string' || typeof sample.label !== 'string') return false
  if (sample.kind !== 'static' && sample.kind !== 'sequence') return false
  if (!Array.isArray(sample.frames) || sample.frames.length === 0) return false
  return sample.frames.every((frame) => {
    if (!frame || typeof frame !== 'object') return false
    const item = frame as Record<string, unknown>
    if (!Array.isArray(item.hands)) return false
    return item.hands.every((hand) => {
      if (!hand || typeof hand !== 'object') return false
      const observed = hand as Record<string, unknown>
      return Array.isArray(observed.landmarks) && observed.landmarks.every(isLandmark)
    })
  })
}

export function parseDatasetFile(raw: unknown): DatasetFile {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Dosya geçerli bir JSON nesnesi değil.')
  }
  const data = raw as Record<string, unknown>
  if (data.version !== 1) {
    throw new Error('Desteklenmeyen veri seti sürümü. Beklenen sürüm: 1.')
  }
  if (!Array.isArray(data.samples) || !data.samples.every(isSample)) {
    throw new Error('Örnek listesi eksik veya bozuk.')
  }
  const labels = Array.isArray(data.labels)
    ? data.labels.filter((label): label is string => typeof label === 'string')
    : uniqueLabels(data.samples)

  return {
    version: 1,
    language: 'tr',
    name: typeof data.name === 'string' ? data.name : 'ice-aktarilan-veriseti',
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : new Date().toISOString(),
    labels,
    samples: data.samples,
  }
}

export function downloadDataset(dataset: DatasetFile): void {
  const blob = new Blob([JSON.stringify(dataset, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${dataset.name}.json`
  anchor.click()
  URL.revokeObjectURL(url)
}

export function shuffleInPlace<T>(items: T[], rng: () => number = Math.random): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    const current = items[i]
    items[i] = items[j]
    items[j] = current
  }
  return items
}
