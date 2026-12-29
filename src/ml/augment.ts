import { yieldToUi } from '../device'
import type { AugmentMultiplier, FrameObservation, Landmark, SkeletonSample } from '../types'
import { mirrorSigningFrame } from '../vision/handedness'

export type AugmentOptions = {
  scaleMin: number
  scaleMax: number
  rotationDeg: number
  translation: number
  jitterStd: number
}

export const DEFAULT_AUGMENT_OPTIONS: AugmentOptions = {
  scaleMin: 0.92,
  scaleMax: 1.08,
  rotationDeg: 12,
  translation: 0.025,
  jitterStd: 0.007,
}

function gaussian(rng: () => number): number {
  const u = Math.max(rng(), 1e-9)
  const v = Math.max(rng(), 1e-9)
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

function cloneLandmark(point: Landmark): Landmark {
  return { ...point }
}

function transformPoint(
  point: Landmark,
  origin: Landmark,
  scale: number,
  cos: number,
  sin: number,
  tx: number,
  ty: number,
  jitterStd: number,
  rng: () => number,
): Landmark {
  const dx = (point.x - origin.x) * scale
  const dy = (point.y - origin.y) * scale
  return {
    x: origin.x + dx * cos - dy * sin + tx + gaussian(rng) * jitterStd,
    y: origin.y + dx * sin + dy * cos + ty + gaussian(rng) * jitterStd,
    z: point.z * scale + gaussian(rng) * jitterStd * 0.4,
    visibility: point.visibility,
  }
}

function handOrigin(frame: FrameObservation): Landmark {
  if (frame.hands[0]?.landmarks[0]) return frame.hands[0].landmarks[0]
  if (frame.pose?.landmarks[0]) return frame.pose.landmarks[0]
  return { x: 0.5, y: 0.5, z: 0 }
}

export function augmentFrame(
  frame: FrameObservation,
  rng: () => number,
  options: AugmentOptions = DEFAULT_AUGMENT_OPTIONS,
  shared?: { scale: number; rotation: number; tx: number; ty: number },
): FrameObservation {
  const scale = shared?.scale ?? options.scaleMin + rng() * (options.scaleMax - options.scaleMin)
  const rotation =
    shared?.rotation ?? ((rng() * 2 - 1) * options.rotationDeg * Math.PI) / 180
  const tx = shared?.tx ?? (rng() * 2 - 1) * options.translation
  const ty = shared?.ty ?? (rng() * 2 - 1) * options.translation
  const cos = Math.cos(rotation)
  const sin = Math.sin(rotation)
  const origin = handOrigin(frame)

  return {
    timestamp: frame.timestamp,
    hands: frame.hands.map((hand) => {
      const wrist = hand.landmarks[0] ?? origin
      return {
        ...hand,
        landmarks: hand.landmarks.map((point) =>
          transformPoint(point, wrist, scale, cos, sin, tx, ty, options.jitterStd, rng),
        ),
      }
    }),
    pose: frame.pose
      ? {
          landmarks: frame.pose.landmarks.map((point) =>
            transformPoint(cloneLandmark(point), origin, scale, cos, sin, tx, ty, options.jitterStd, rng),
          ),
        }
      : null,
  }
}

export function augmentSample(
  sample: SkeletonSample,
  rng: () => number,
  options: AugmentOptions = DEFAULT_AUGMENT_OPTIONS,
): SkeletonSample {
  const shared = {
    scale: options.scaleMin + rng() * (options.scaleMax - options.scaleMin),
    rotation: ((rng() * 2 - 1) * options.rotationDeg * Math.PI) / 180,
    tx: (rng() * 2 - 1) * options.translation,
    ty: (rng() * 2 - 1) * options.translation,
  }

  return {
    ...sample,
    id: `${sample.id}-aug-${Math.floor(rng() * 1_000_000)}`,
    source: sample.source,
    frames: sample.frames.map((frame) => augmentFrame(frame, rng, options, shared)),
  }
}

export function mirrorSample(sample: SkeletonSample): SkeletonSample {
  return {
    ...sample,
    id: `${sample.id}-mirror`,
    frames: sample.frames.map(mirrorSigningFrame),
  }
}

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state += 0x6d2b79f5
    let next = Math.imul(state ^ (state >>> 15), 1 | state)
    next ^= next + Math.imul(next ^ (next >>> 7), 61 | next)
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296
  }
}

function hashString(value: string, seed = 2166136261): number {
  let hash = seed >>> 0
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export function knnAugmentSeed(samples: SkeletonSample[], multiplier: AugmentMultiplier): number {
  const fingerprint = samples
    .map((sample) => `${sample.id}:${sample.label}:${sample.frames.length}`)
    .sort()
    .join('|')
  return hashString(`${multiplier}|${fingerprint}`)
}

export function expandDatasetDeterministic(
  samples: SkeletonSample[],
  multiplier: AugmentMultiplier,
): SkeletonSample[] {
  return expandDataset(samples, multiplier, createSeededRng(knnAugmentSeed(samples, multiplier)))
}

export function expandDataset(
  samples: SkeletonSample[],
  multiplier: AugmentMultiplier,
  rng: () => number = Math.random,
): SkeletonSample[] {
  const expanded = [...samples]
  if (multiplier > 1) {
    for (const sample of samples) {
      for (let i = 1; i < multiplier; i += 1) {
        expanded.push(augmentSample(sample, rng))
      }
    }
  }
  return [...expanded, ...expanded.map(mirrorSample)]
}

export async function expandDatasetAsync(
  samples: SkeletonSample[],
  multiplier: AugmentMultiplier,
  rng: () => number = Math.random,
): Promise<SkeletonSample[]> {
  const expanded = [...samples]
  if (multiplier > 1) {
    let made = 0
    for (const sample of samples) {
      for (let i = 1; i < multiplier; i += 1) {
        expanded.push(augmentSample(sample, rng))
        made += 1
        if (made % 6 === 0) await yieldToUi()
      }
    }
  }
  const mirrored: SkeletonSample[] = []
  for (let index = 0; index < expanded.length; index += 1) {
    mirrored.push(mirrorSample(expanded[index]))
    if (index % 8 === 7) await yieldToUi()
  }
  return [...expanded, ...mirrored]
}
