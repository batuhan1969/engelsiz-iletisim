import type { FrameObservation, ModelKind, Prediction } from '../types'
import { mirrorSigningFrame } from '../vision/handedness'
import { extractSequenceFeatures, slidingWindow } from './features'
import { predictKnn, type KnnModel } from './knn'
import { predictMlp, type NeuralModel } from './neural'

export type Classifier = {
  knn: KnnModel | null
  mlp: NeuralModel | null
  preferred: ModelKind
}

export type SmoothedPrediction = Prediction & {
  stable: boolean
  rawLabel: string
}

export class PredictionSmoother {
  private history: Prediction[] = []
  private stableLabel = ''
  private stableConfidence = 0
  private readonly size: number
  private readonly minVotes: number
  private readonly threshold: number

  constructor(size = 8, minVotes = 5, threshold = 0.55) {
    this.size = size
    this.minVotes = minVotes
    this.threshold = threshold
  }

  reset(): void {
    this.history = []
    this.stableLabel = ''
    this.stableConfidence = 0
  }

  push(prediction: Prediction): SmoothedPrediction {
    this.history.push(prediction)
    if (this.history.length > this.size) this.history.shift()

    const votes = new Map<string, { count: number; confidence: number }>()
    for (const item of this.history) {
      if (!item.label) continue
      const current = votes.get(item.label) ?? { count: 0, confidence: 0 }
      current.count += 1
      current.confidence += item.confidence
      votes.set(item.label, current)
    }

    let bestLabel = ''
    let bestCount = 0
    let bestConfidence = 0
    for (const [label, value] of votes) {
      const confidence = value.confidence / value.count
      if (value.count > bestCount || (value.count === bestCount && confidence > bestConfidence)) {
        bestLabel = label
        bestCount = value.count
        bestConfidence = confidence
      }
    }

    const stable = bestCount >= this.minVotes && bestConfidence >= this.threshold
    if (stable) {
      this.stableLabel = bestLabel
      this.stableConfidence = bestConfidence
    }

    return {
      label: stable ? bestLabel : this.stableLabel,
      confidence: stable ? bestConfidence : this.stableConfidence,
      scores: prediction.scores,
      stable,
      rawLabel: prediction.label,
    }
  }
}

async function scoreFeatures(classifier: Classifier, features: Float32Array): Promise<Prediction> {
  const useMlp = classifier.preferred === 'mlp' && classifier.mlp
  if (useMlp && classifier.mlp) {
    return predictMlp(classifier.mlp, features)
  }
  if (classifier.knn) {
    return predictKnn(classifier.knn, features)
  }
  return { label: '', confidence: 0, scores: [] }
}

export async function predictFrames(
  classifier: Classifier,
  frames: FrameObservation[],
): Promise<Prediction> {
  const window = slidingWindow(frames)
  const direct = await scoreFeatures(classifier, extractSequenceFeatures(window))
  // Score the horizontal mirror too, so a sign trained on one hand still matches the other.
  const mirrored = await scoreFeatures(
    classifier,
    extractSequenceFeatures(window.map(mirrorSigningFrame)),
  )
  return mirrored.confidence > direct.confidence ? mirrored : direct
}

export type SentenceTick = {
  tokens: string[]
  changed: boolean
  finalize: boolean
}

export class SentenceAssembler {
  private tokens: string[] = []
  private lastLabel = ''
  private lastSignAt = 0
  private open = false
  private finalized = false
  private finalizedLabel = ''

  reset(): void {
    this.tokens = []
    this.lastLabel = ''
    this.lastSignAt = 0
    this.open = false
    this.finalized = false
    this.finalizedLabel = ''
  }

  snapshot(): string[] {
    return [...this.tokens]
  }

  consider(label: string, stable: boolean, handsPresent: boolean, now = Date.now()): SentenceTick {
    if (handsPresent && stable && label) {
      if (this.finalized && label === this.finalizedLabel) {
        return { tokens: this.snapshot(), changed: false, finalize: false }
      }
      if (this.finalized) this.reset()
      if (label !== this.lastLabel) {
        this.tokens.push(label)
        this.lastLabel = label
        this.open = true
        this.lastSignAt = now
        return { tokens: this.snapshot(), changed: true, finalize: false }
      }
      this.lastSignAt = now
      this.open = true
      return { tokens: this.snapshot(), changed: false, finalize: false }
    }

    if (this.open && !this.finalized && this.tokens.length > 0 && this.lastSignAt > 0 && now - this.lastSignAt >= 2500) {
      this.finalized = true
      this.open = false
      this.finalizedLabel = this.tokens[this.tokens.length - 1] ?? ''
      this.lastLabel = ''
      return { tokens: this.snapshot(), changed: false, finalize: true }
    }

    return { tokens: this.snapshot(), changed: false, finalize: false }
  }
}
