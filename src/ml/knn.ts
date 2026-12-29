import { yieldToUi } from '../device'
import type { Prediction } from '../types'
import { featureDistance } from './features'
import type { LabeledFeatures } from './dataset'

export type KnnModel = {
  kind: 'knn'
  labels: string[]
  items: LabeledFeatures[]
  k: number
}

export function trainKnn(items: LabeledFeatures[], labels: string[], k = 5): KnnModel {
  return {
    kind: 'knn',
    labels,
    items,
    k: Math.max(1, Math.min(k, items.length)),
  }
}

export function predictKnn(model: KnnModel, features: Float32Array): Prediction {
  if (model.items.length === 0 || model.labels.length === 0) {
    return { label: '', confidence: 0, scores: [] }
  }

  const ranked = model.items
    .map((item) => ({
      label: item.label,
      distance: featureDistance(features, item.features),
    }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, model.k)

  const votes = new Map<string, number>()
  for (const label of model.labels) votes.set(label, 0)

  for (const neighbor of ranked) {
    const weight = 1 / (neighbor.distance * neighbor.distance + 1e-6)
    votes.set(neighbor.label, (votes.get(neighbor.label) ?? 0) + weight)
  }

  const total = [...votes.values()].reduce((sum, value) => sum + value, 0) || 1
  const scores = model.labels
    .map((label) => ({ label, score: (votes.get(label) ?? 0) / total }))
    .sort((a, b) => b.score - a.score)

  return {
    label: scores[0]?.label ?? '',
    confidence: scores[0]?.score ?? 0,
    scores,
  }
}

export function evaluateKnn(model: KnnModel, items: LabeledFeatures[]): number {
  if (items.length === 0) return 0
  let correct = 0
  for (const item of items) {
    const prediction = predictKnn(model, item.features)
    if (prediction.label === item.label) correct += 1
  }
  return correct / items.length
}

export async function evaluateKnnAsync(model: KnnModel, items: LabeledFeatures[]): Promise<number> {
  if (items.length === 0) return 0
  let correct = 0
  for (let index = 0; index < items.length; index += 1) {
    const prediction = predictKnn(model, items[index].features)
    if (prediction.label === items[index].label) correct += 1
    if (index % 6 === 5) await yieldToUi()
  }
  return correct / items.length
}
