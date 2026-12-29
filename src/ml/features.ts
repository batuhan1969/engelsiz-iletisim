import {
  FRAME_FEATURE_SIZE,
  HAND_LANDMARK_COUNT,
  SEQUENCE_FEATURE_SIZE,
  SEQUENCE_WINDOW,
} from '../constants'
import type { FrameObservation, HandObservation, Landmark } from '../types'

export type NormalizedHand = {
  present: boolean
  points: Array<{ x: number; y: number }>
}

function distance(a: Landmark, b: Landmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function normalizeHand(hand: HandObservation | undefined): NormalizedHand {
  if (!hand || hand.landmarks.length < HAND_LANDMARK_COUNT) {
    return {
      present: false,
      points: Array.from({ length: HAND_LANDMARK_COUNT }, () => ({ x: 0, y: 0 })),
    }
  }

  const wrist = hand.landmarks[0]
  const middleMcp = hand.landmarks[9]
  const scale = Math.max(distance(wrist, middleMcp), 1e-4)

  return {
    present: true,
    points: hand.landmarks.slice(0, HAND_LANDMARK_COUNT).map((point) => ({
      x: (point.x - wrist.x) / scale,
      y: (point.y - wrist.y) / scale,
    })),
  }
}

function assignHands(hands: HandObservation[]): [HandObservation | undefined, HandObservation | undefined] {
  // Labels name the subject's own hands. Slot 0 is the left hand, slot 1 the right hand.
  // Live camera and imported frames stay in unmirrored image space, where the
  // subject's right hand sits on the image left.
  const left = hands.find((hand) => hand.handedness === 'Left')
  const right = hands.find((hand) => hand.handedness === 'Right')

  if (left || right) {
    if (left && right) return [left, right]
    if (hands.length === 2) {
      const sorted = [...hands].sort((a, b) => a.landmarks[0].x - b.landmarks[0].x)
      return [sorted[1], sorted[0]]
    }
    return [left, right]
  }

  if (hands.length === 0) return [undefined, undefined]
  if (hands.length === 1) {
    return hands[0].landmarks[0].x < 0.5 ? [undefined, hands[0]] : [hands[0], undefined]
  }

  const sorted = [...hands].sort((a, b) => a.landmarks[0].x - b.landmarks[0].x)
  return [sorted[1], sorted[0]]
}

export function extractFrameFeatures(frame: FrameObservation): Float32Array {
  const [leftHand, rightHand] = assignHands(frame.hands)
  const left = normalizeHand(leftHand)
  const right = normalizeHand(rightHand)
  const features = new Float32Array(FRAME_FEATURE_SIZE)
  let offset = 0

  for (const hand of [left, right]) {
    for (const point of hand.points) {
      features[offset] = point.x
      features[offset + 1] = point.y
      offset += 2
    }
    features[offset] = hand.present ? 1 : 0
    offset += 1
  }

  features[offset] = leftHand?.landmarks[0]?.x ?? 0
  features[offset + 1] = leftHand?.landmarks[0]?.y ?? 0
  features[offset + 2] = rightHand?.landmarks[0]?.x ?? 0
  features[offset + 3] = rightHand?.landmarks[0]?.y ?? 0

  return features
}

function resampleFrames(frames: FrameObservation[], windowSize: number): FrameObservation[] {
  if (frames.length === 0) {
    return []
  }
  if (frames.length === 1) {
    return Array.from({ length: windowSize }, () => frames[0])
  }

  const sampled: FrameObservation[] = []
  for (let i = 0; i < windowSize; i += 1) {
    const t = (i / (windowSize - 1)) * (frames.length - 1)
    const index = Math.round(t)
    sampled.push(frames[Math.min(frames.length - 1, index)])
  }
  return sampled
}

function meanVector(vectors: Float32Array[]): Float32Array {
  const size = vectors[0]?.length ?? FRAME_FEATURE_SIZE
  const mean = new Float32Array(size)
  if (vectors.length === 0) return mean
  for (const vector of vectors) {
    for (let i = 0; i < size; i += 1) mean[i] += vector[i]
  }
  for (let i = 0; i < size; i += 1) mean[i] /= vectors.length
  return mean
}

function stdVector(vectors: Float32Array[], mean: Float32Array): Float32Array {
  const std = new Float32Array(mean.length)
  if (vectors.length === 0) return std
  for (const vector of vectors) {
    for (let i = 0; i < mean.length; i += 1) {
      const delta = vector[i] - mean[i]
      std[i] += delta * delta
    }
  }
  for (let i = 0; i < mean.length; i += 1) {
    std[i] = Math.sqrt(std[i] / vectors.length)
  }
  return std
}

function velocityVector(vectors: Float32Array[]): Float32Array {
  const size = vectors[0]?.length ?? FRAME_FEATURE_SIZE
  const velocity = new Float32Array(size)
  if (vectors.length < 2) return velocity
  for (let i = 1; i < vectors.length; i += 1) {
    for (let j = 0; j < size; j += 1) {
      velocity[j] += vectors[i][j] - vectors[i - 1][j]
    }
  }
  for (let j = 0; j < size; j += 1) velocity[j] /= vectors.length - 1
  return velocity
}

export function extractSequenceFeatures(
  frames: FrameObservation[],
  windowSize = SEQUENCE_WINDOW,
): Float32Array {
  const features = new Float32Array(SEQUENCE_FEATURE_SIZE)
  if (frames.length === 0) return features

  const window = resampleFrames(frames, windowSize)
  const frameFeatures = window.map(extractFrameFeatures)
  const last = frameFeatures[frameFeatures.length - 1]
  const mean = meanVector(frameFeatures)
  const std = stdVector(frameFeatures, mean)
  const velocity = velocityVector(frameFeatures)

  features.set(last, 0)
  features.set(mean, FRAME_FEATURE_SIZE)
  features.set(std, FRAME_FEATURE_SIZE * 2)
  features.set(velocity, FRAME_FEATURE_SIZE * 3)
  return features
}

export function slidingWindow(
  frames: FrameObservation[],
  windowSize = SEQUENCE_WINDOW,
): FrameObservation[] {
  if (frames.length <= windowSize) return frames
  return frames.slice(frames.length - windowSize)
}

export function featureDistance(a: Float32Array, b: Float32Array): number {
  const length = Math.min(a.length, b.length)
  let sum = 0
  for (let i = 0; i < length; i += 1) {
    const delta = a[i] - b[i]
    sum += delta * delta
  }
  return Math.sqrt(sum)
}
