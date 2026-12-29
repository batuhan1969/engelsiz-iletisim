export type Landmark = {
  x: number
  y: number
  z: number
  visibility?: number
}

export type Handedness = 'Left' | 'Right'

export type HandObservation = {
  handedness: Handedness
  score: number
  landmarks: Landmark[]
}

export type PoseObservation = {
  landmarks: Landmark[]
}

export type FrameObservation = {
  timestamp: number
  hands: HandObservation[]
  pose: PoseObservation | null
}

export type SampleKind = 'static' | 'sequence'

export type SampleSource =
  | 'camera'
  | 'demo'
  | 'import'
  | 'feedback'
  | 'video'
  | 'synthetic-seed'
  | 'auto'
  | 'manual'

export type SkeletonSample = {
  id: string
  label: string
  kind: SampleKind
  createdAt: string
  source: SampleSource
  frames: FrameObservation[]
  /** Subject left/right labels. `anatomical` marks the earlier swapped live labels. */
  handednessSpace?: 'anatomical' | 'subject'
}

export type DatasetFile = {
  version: 1
  language: 'tr'
  name: string
  exportedAt: string
  labels: string[]
  samples: SkeletonSample[]
}

export type VisionMode = 'idle' | 'camera' | 'demo'

export type ModelKind = 'knn' | 'mlp'

export type AugmentMultiplier = 1 | 5 | 10

export type TrainMetrics = {
  kind: ModelKind
  epochs: number
  trainAccuracy: number
  valAccuracy: number
  finalLoss: number
  sampleCount: number
  augmentedCount: number
  labels: string[]
  history: Array<{ epoch: number; loss: number; accuracy: number; valAccuracy: number }>
  trainedAt: string
}

export type Prediction = {
  label: string
  confidence: number
  scores: Array<{ label: string; score: number }>
}

export type TargetLang = 'TR' | 'EN'

export type AppSettings = {
  augmentMultiplier: AugmentMultiplier
  modelKind: ModelKind
  confidenceThreshold: number
  autoSpeak: boolean
  targetLang: TargetLang
  liveRecognition: boolean
  showSkeleton: boolean
}

export type LibraryEntry = {
  id: string
  sourceText: string
  translatedText: string
  targetLang: TargetLang
  createdAt: string
}

export type FeedbackStats = {
  correct: number
  wrong: number
  retrains: number
}
