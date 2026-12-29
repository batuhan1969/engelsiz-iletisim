import { DEMO_LABELS } from '../constants'
import type { FrameObservation, HandObservation, Landmark, SkeletonSample } from '../types'

export type FingerCurl = [number, number, number, number, number]

export type HandPose = {
  wristX: number
  wristY: number
  scale: number
  rotation: number
  curls: FingerCurl
  spread: number
}

const OPEN: FingerCurl = [0.08, 0.05, 0.05, 0.06, 0.08]
const FIST: FingerCurl = [0.72, 0.92, 0.94, 0.93, 0.9]
const POINT: FingerCurl = [0.7, 0.05, 0.92, 0.93, 0.9]
const THANKS: FingerCurl = [0.15, 0.12, 0.12, 0.14, 0.16]

function landmark(x: number, y: number, z = 0, visibility = 1): Landmark {
  return { x, y, z, visibility }
}

function rotate(x: number, y: number, angle: number): { x: number; y: number } {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return { x: x * cos - y * sin, y: x * sin + y * cos }
}

function curledFinger(
  originX: number,
  originY: number,
  lengths: [number, number, number],
  curl: number,
  lean: number,
): Landmark[] {
  const joints: Landmark[] = []
  let x = originX
  let y = originY
  for (let i = 0; i < 3; i += 1) {
    const angle = -Math.PI / 2 + lean + curl * (0.7 + i * 0.55)
    x += Math.cos(angle) * lengths[i]
    y += Math.sin(angle) * lengths[i]
    joints.push(landmark(x, y, -0.012 * (i + 1)))
  }
  return joints
}

export function buildHand(pose: HandPose, handedness: 'Left' | 'Right'): HandObservation {
  const mirror = handedness === 'Left' ? -1 : 1
  const local: Landmark[] = [landmark(0, 0)]

  const thumbOrigin = { x: -0.22 * mirror, y: -0.06 }
  local.push(landmark(thumbOrigin.x, thumbOrigin.y, 0.01))
  local.push(
    ...curledFinger(thumbOrigin.x, thumbOrigin.y, [0.16, 0.13, 0.11], pose.curls[0], -1.05 * mirror),
  )

  const bases = [-0.15, -0.05, 0.06, 0.16]
  const lengths: Array<[number, number, number]> = [
    [0.2, 0.16, 0.13],
    [0.22, 0.18, 0.15],
    [0.2, 0.16, 0.13],
    [0.16, 0.13, 0.11],
  ]
  bases.forEach((base, index) => {
    const spread = (base + (index - 1.5) * pose.spread * 0.035) * mirror
    local.push(landmark(spread, -0.3))
    local.push(...curledFinger(spread, -0.3, lengths[index], pose.curls[index + 1], spread * 0.55))
  })

  return {
    handedness,
    score: 0.99,
    landmarks: local.map((point) => {
      const rotated = rotate(point.x, point.y, pose.rotation)
      return landmark(
        pose.wristX + rotated.x * pose.scale,
        pose.wristY + rotated.y * pose.scale,
        point.z,
      )
    }),
  }
}

function upperBody(leftWrist: Landmark, rightWrist: Landmark): Landmark[] {
  const pose = Array.from({ length: 33 }, () => landmark(0.5, 0.5, 0, 0))
  pose[0] = landmark(0.5, 0.18)
  pose[11] = landmark(0.38, 0.34)
  pose[12] = landmark(0.62, 0.34)
  pose[13] = landmark(0.3, 0.5)
  pose[14] = landmark(0.7, 0.5)
  pose[15] = { ...leftWrist, visibility: 1 }
  pose[16] = { ...rightWrist, visibility: 1 }
  pose[23] = landmark(0.42, 0.72)
  pose[24] = landmark(0.58, 0.72)
  return pose
}

function noise(value: number, amount: number, rng: () => number): number {
  return value + (rng() * 2 - 1) * amount
}

function signPose(label: string, t: number, rng: () => number): FrameObservation {
  const wave = Math.sin(t * Math.PI * 2)
  let right: HandPose
  let left: HandPose | null = null

  switch (label) {
    case 'Merhaba':
      right = {
        wristX: 0.62 + wave * 0.05,
        wristY: 0.58,
        scale: 0.2,
        rotation: wave * 0.25,
        curls: OPEN,
        spread: 0.8,
      }
      break
    case 'Teşekkürler':
      right = {
        wristX: 0.58,
        wristY: 0.34 + t * 0.16,
        scale: 0.19,
        rotation: 0.15,
        curls: THANKS,
        spread: 0.3,
      }
      break
    case 'Evet':
      right = {
        wristX: 0.6,
        wristY: 0.52 + wave * 0.045,
        scale: 0.18,
        rotation: 0.05,
        curls: FIST,
        spread: 0.05,
      }
      break
    case 'Hayır':
      right = {
        wristX: 0.6 + wave * 0.06,
        wristY: 0.5,
        scale: 0.2,
        rotation: wave * 0.45,
        curls: POINT,
        spread: 0.1,
      }
      break
    case 'Yardım':
      left = {
        wristX: 0.4,
        wristY: 0.6,
        scale: 0.18,
        rotation: -0.2,
        curls: OPEN,
        spread: 0.5,
      }
      right = {
        wristX: 0.5,
        wristY: 0.5 - t * 0.04,
        scale: 0.16,
        rotation: 0.1,
        curls: FIST,
        spread: 0.05,
      }
      break
    default:
      right = {
        wristX: 0.6,
        wristY: 0.55,
        scale: 0.2,
        rotation: 0,
        curls: OPEN,
        spread: 0.4,
      }
  }

  const jitter = (pose: HandPose): HandPose => ({
    ...pose,
    wristX: noise(pose.wristX, 0.008, rng),
    wristY: noise(pose.wristY, 0.008, rng),
    rotation: noise(pose.rotation, 0.03, rng),
    scale: noise(pose.scale, 0.006, rng),
  })

  const rightHand = buildHand(jitter(right), 'Right')
  const hands = left ? [buildHand(jitter(left), 'Left'), rightHand] : [rightHand]
  const leftWrist = left ? hands[0].landmarks[0] : landmark(0.32, 0.62)
  const rightWrist = rightHand.landmarks[0]

  return {
    timestamp: t * 1000,
    hands,
    pose: { landmarks: upperBody(leftWrist, rightWrist) },
  }
}

export function synthesizeFrame(label: string, t: number, rng: () => number = Math.random): FrameObservation {
  return signPose(label, t, rng)
}

export function synthesizeIdleFrame(t: number): FrameObservation {
  const sway = Math.sin(t * Math.PI * 2) * 0.01
  return {
    timestamp: t * 1000,
    hands: [],
    pose: {
      landmarks: upperBody(landmark(0.32 + sway, 0.64), landmark(0.68 - sway, 0.64)),
    },
  }
}

function makeSample(
  label: string,
  kind: 'static' | 'sequence',
  index: number,
  rng: () => number,
): SkeletonSample {
  const frames =
    kind === 'static'
      ? [signPose(label, 0.45, rng)]
      : Array.from({ length: 16 }, (_, frameIndex) => signPose(label, frameIndex / 15, rng))

  return {
    id: `seed-${label}-${kind}-${index}`,
    label,
    kind,
    createdAt: new Date().toISOString(),
    source: 'synthetic-seed',
    frames,
  }
}

export function createSeedDataset(rng: () => number = Math.random): SkeletonSample[] {
  const samples: SkeletonSample[] = []
  for (const label of DEMO_LABELS) {
    for (let i = 0; i < 6; i += 1) samples.push(makeSample(label, 'static', i, rng))
    for (let i = 0; i < 4; i += 1) samples.push(makeSample(label, 'sequence', i, rng))
  }
  return samples
}

export type DemoCue = {
  label: string | null
  frame: FrameObservation
}

export function createDemoStream() {
  const cycle = [...DEMO_LABELS]
  const started = performance.now()

  return {
    next(): DemoCue {
      const elapsed = (performance.now() - started) / 1000
      const slot = 2.4
      const index = Math.floor(elapsed / slot) % (cycle.length + 1)
      const local = (elapsed % slot) / slot
      if (index === cycle.length || local < 0.18 || local > 0.88) {
        return { label: null, frame: synthesizeIdleFrame(elapsed) }
      }
      const label = cycle[index]
      const t = (local - 0.18) / 0.7
      return { label, frame: synthesizeFrame(label, t, () => 0.5) }
    },
  }
}
