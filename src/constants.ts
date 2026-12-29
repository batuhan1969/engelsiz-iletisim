import type { AppSettings } from './types'

export { DEMO_LABELS, STARTER_LABELS } from './data/tidStarter'

export const HAND_LANDMARK_COUNT = 21
export const POSE_LANDMARK_COUNT = 33
export const SEQUENCE_WINDOW = 16
export const FRAME_FEATURE_SIZE = 2 * (HAND_LANDMARK_COUNT * 2 + 1) + 4
export const SEQUENCE_FEATURE_SIZE = FRAME_FEATURE_SIZE * 4

export const STORAGE_KEYS = {
  labels: 'engelsiz.labels',
  settings: 'engelsiz.settings',
  feedback: 'engelsiz.feedback',
  modelMeta: 'engelsiz.modelMeta',
  seeded: 'engelsiz.seeded.v3',
  history: 'engelsiz.history',
  favorites: 'engelsiz.favorites',
  profile: 'engelsiz.profile.v1',
} as const

export const DEFAULT_SETTINGS: AppSettings = {
  augmentMultiplier: 5,
  modelKind: 'mlp',
  confidenceThreshold: 0.55,
  autoSpeak: false,
  targetLang: 'EN',
  liveRecognition: true,
  showSkeleton: true,
}

export const TARGET_LANGS: Array<{ id: AppSettings['targetLang']; label: string; speech: string }> = [
  { id: 'TR', label: 'TR', speech: 'tr-TR' },
  { id: 'EN', label: 'EN', speech: 'en-US' },
]

export const MEDIAPIPE_WASM =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm'

export const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

export const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'

export const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [0, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [0, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [5, 9],
  [9, 13],
  [13, 17],
]

export const POSE_BODY_CONNECTIONS: Array<[number, number]> = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
]

// PoseLandmarker only estimates three hand points per side: pinky, index, thumb.
export const POSE_HAND_STUB_CONNECTIONS: Array<[number, number]> = [
  [15, 17],
  [15, 19],
  [15, 21],
  [16, 18],
  [16, 20],
  [16, 22],
]
