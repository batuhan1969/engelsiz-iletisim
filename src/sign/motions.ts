import { buildHand, type FingerCurl, type HandPose } from '../data/synthetic'
import type { FrameObservation, Landmark, SkeletonSample } from '../types'
import { framesForAvatar } from '../vision/handedness'
import { findStudioSample } from './studioBridge'
import type { GlossToken } from './tidGloss'

export type FaceCue = 'neutral' | 'nod' | 'shake' | 'question' | 'smile'

export type AvatarClip = {
  gloss: string
  description: string
  frames: FrameObservation[]
  face: FaceCue
  fromStudio: boolean
}

const OPEN: FingerCurl = [0.08, 0.05, 0.05, 0.06, 0.08]
const FIST: FingerCurl = [0.72, 0.92, 0.94, 0.93, 0.9]
const POINT: FingerCurl = [0.7, 0.05, 0.92, 0.93, 0.9]
const THANKS: FingerCurl = [0.15, 0.12, 0.12, 0.14, 0.16]
const OK: FingerCurl = [0.2, 0.85, 0.1, 0.1, 0.12]

const LETTER_CURLS: Record<string, FingerCurl> = {
  A: [0.15, 0.95, 0.95, 0.95, 0.95],
  B: [0.85, 0.05, 0.05, 0.05, 0.05],
  C: [0.35, 0.4, 0.42, 0.4, 0.38],
  Ç: [0.4, 0.45, 0.48, 0.46, 0.42],
  D: [0.55, 0.05, 0.9, 0.92, 0.9],
  E: [0.7, 0.75, 0.78, 0.76, 0.74],
  F: [0.15, 0.8, 0.08, 0.08, 0.08],
  G: [0.2, 0.08, 0.92, 0.94, 0.92],
  Ğ: [0.25, 0.1, 0.9, 0.92, 0.55],
  H: [0.55, 0.08, 0.08, 0.92, 0.92],
  I: [0.7, 0.92, 0.94, 0.93, 0.08],
  İ: [0.65, 0.9, 0.92, 0.9, 0.12],
  J: [0.7, 0.92, 0.94, 0.93, 0.2],
  K: [0.25, 0.08, 0.12, 0.9, 0.9],
  L: [0.08, 0.05, 0.94, 0.94, 0.94],
  M: [0.8, 0.7, 0.72, 0.74, 0.9],
  N: [0.8, 0.7, 0.72, 0.9, 0.92],
  O: [0.35, 0.45, 0.48, 0.46, 0.42],
  Ö: [0.4, 0.5, 0.52, 0.5, 0.46],
  P: [0.3, 0.1, 0.15, 0.9, 0.9],
  R: [0.55, 0.08, 0.12, 0.92, 0.92],
  S: [0.55, 0.9, 0.92, 0.9, 0.88],
  Ş: [0.5, 0.88, 0.9, 0.88, 0.7],
  T: [0.45, 0.7, 0.92, 0.92, 0.9],
  U: [0.6, 0.08, 0.08, 0.92, 0.92],
  Ü: [0.55, 0.1, 0.12, 0.9, 0.9],
  V: [0.6, 0.08, 0.08, 0.92, 0.92],
  Y: [0.08, 0.92, 0.94, 0.93, 0.08],
  Z: [0.65, 0.08, 0.92, 0.92, 0.9],
}

function landmark(x: number, y: number, z = 0, visibility = 1): Landmark {
  return { x, y, z, visibility }
}

function upperBody(leftWrist: Landmark, rightWrist: Landmark, headX = 0.5, headY = 0.18): Landmark[] {
  const pose = Array.from({ length: 33 }, () => landmark(0.5, 0.5, 0, 0))
  pose[0] = landmark(headX, headY)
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

function frameFromHands(t: number, right: HandPose, left?: HandPose, headX = 0.5, headY = 0.18): FrameObservation {
  const rightHand = buildHand(right, 'Right')
  const hands = left ? [buildHand(left, 'Left'), rightHand] : [rightHand]
  const leftWrist = left ? hands[0].landmarks[0] : landmark(0.32, 0.64)
  return {
    timestamp: t * 1000,
    hands,
    pose: { landmarks: upperBody(leftWrist, rightHand.landmarks[0], headX, headY) },
  }
}

function sequence(count: number, build: (t: number) => FrameObservation): FrameObservation[] {
  return Array.from({ length: count }, (_, index) => build(index / Math.max(1, count - 1)))
}

function builtinFrames(gloss: string): { frames: FrameObservation[]; face: FaceCue } {
  const wave = (t: number) => Math.sin(t * Math.PI * 2)

  switch (gloss) {
    case 'MERHABA':
    case 'HOŞÇAKAL':
      return {
        face: 'smile',
        frames: sequence(16, (t) =>
          frameFromHands(t, {
            wristX: 0.64 + wave(t) * 0.045,
            wristY: 0.38,
            scale: 0.2,
            rotation: wave(t) * 0.12,
            curls: OPEN,
            spread: 0.8,
          }),
        ),
      }
    case 'TEŞEKKÜRLER':
      return {
        face: 'nod',
        frames: sequence(14, (t) =>
          frameFromHands(t, {
            wristX: 0.56,
            wristY: 0.28 + t * 0.18,
            scale: 0.19,
            rotation: 0.1,
            curls: THANKS,
            spread: 0.25,
          }),
        ),
      }
    case 'EVET':
      return {
        face: 'nod',
        frames: sequence(12, (t) =>
          frameFromHands(t, {
            wristX: 0.58,
            wristY: 0.44 + wave(t) * 0.035,
            scale: 0.18,
            rotation: 0.04,
            curls: FIST,
            spread: 0.05,
          }),
        ),
      }
    case 'HAYIR':
    case 'DEĞİL':
      return {
        face: 'shake',
        frames: sequence(12, (t) =>
          frameFromHands(
            t,
            {
            wristX: 0.62 + wave(t) * 0.05,
            wristY: 0.4,
              scale: 0.2,
              rotation: wave(t) * 0.4,
              curls: POINT,
              spread: 0.1,
            },
            undefined,
            0.5 + wave(t) * 0.02,
          ),
        ),
      }
    case 'YARDIM':
      return {
        face: 'neutral',
        frames: sequence(14, (t) =>
          frameFromHands(
            t,
            {
              wristX: 0.52,
              wristY: 0.43 - t * 0.03,
              scale: 0.15,
              rotation: 0.04,
              curls: FIST,
              spread: 0.04,
            },
            {
              wristX: 0.46,
              wristY: 0.52 - t * 0.03,
              scale: 0.17,
              rotation: 0.02,
              curls: OPEN,
              spread: 0.28,
            },
          ),
        ),
      }
    case 'SORU':
    case 'NASILSIN':
    case 'NEREDE':
      return {
        face: 'question',
        frames: sequence(12, (t) =>
          frameFromHands(
            t,
            {
              wristX: 0.62,
              wristY: 0.5,
              scale: 0.18,
              rotation: wave(t) * 0.2,
              curls: OPEN,
              spread: 0.6,
            },
            {
              wristX: 0.38,
              wristY: 0.5,
              scale: 0.18,
              rotation: -wave(t) * 0.2,
              curls: OPEN,
              spread: 0.6,
            },
            0.5,
            0.17,
          ),
        ),
      }
    case 'BEN':
      return {
        face: 'neutral',
        frames: sequence(8, (t) =>
          frameFromHands(t, {
            wristX: 0.5,
            wristY: 0.42,
            scale: 0.17,
            rotation: -0.4,
            curls: POINT,
            spread: 0.05,
          }),
        ),
      }
    case 'SEN':
      return {
        face: 'neutral',
        frames: sequence(8, (t) =>
          frameFromHands(t, {
            wristX: 0.58,
            wristY: 0.4,
            scale: 0.18,
            rotation: -1.2,
            curls: POINT,
            spread: 0.05,
          }),
        ),
      }
    case 'TAMAM':
      return {
        face: 'nod',
        frames: sequence(8, (t) =>
          frameFromHands(t, {
            wristX: 0.6,
            wristY: 0.46,
            scale: 0.18,
            rotation: 0.1,
            curls: OK,
            spread: 0.2,
          }),
        ),
      }
    case 'LÜTFEN':
    case 'ÖZÜR':
      return {
        face: 'neutral',
        frames: sequence(12, (t) =>
          frameFromHands(t, {
            wristX: 0.5 + Math.cos(t * Math.PI * 2) * 0.04,
            wristY: 0.46 + Math.sin(t * Math.PI * 2) * 0.04,
            scale: 0.18,
            rotation: 0.2,
            curls: gloss === 'ÖZÜR' ? FIST : OPEN,
            spread: 0.2,
          }),
        ),
      }
    case 'İYİYİM':
      return {
        face: 'smile',
        frames: sequence(8, (t) =>
          frameFromHands(t, {
            wristX: 0.6,
            wristY: 0.48 - t * 0.04,
            scale: 0.18,
            rotation: -0.2,
            curls: [0.05, 0.92, 0.94, 0.93, 0.9],
            spread: 0.05,
          }),
        ),
      }
    case 'SU':
      return {
        face: 'neutral',
        frames: sequence(12, (t) =>
          frameFromHands(t, {
            wristX: 0.54,
            wristY: 0.34 + Math.abs(wave(t)) * 0.06,
            scale: 0.17,
            rotation: -0.3,
            curls: [0.4, 0.35, 0.9, 0.92, 0.9],
            spread: 0.1,
          }),
        ),
      }
    case 'GÜNAYDIN':
      return {
        face: 'neutral',
        frames: sequence(10, (t) =>
          frameFromHands(t, {
            wristX: 0.58,
            wristY: 0.4 - t * 0.12,
            scale: 0.19,
            rotation: 0.05,
            curls: OPEN,
            spread: 0.7,
          }),
        ),
      }
    case 'ANLADIM':
      return {
        face: 'nod',
        frames: sequence(8, (t) =>
          frameFromHands(t, {
            wristX: 0.56,
            wristY: 0.28,
            scale: 0.17,
            rotation: -0.8 + t * 0.4,
            curls: POINT,
            spread: 0.05,
          }),
        ),
      }
    case 'BEKLE':
      return {
        face: 'neutral',
        frames: sequence(8, (t) =>
          frameFromHands(
            t,
            {
              wristX: 0.62,
              wristY: 0.5,
              scale: 0.18,
              rotation: 0.1,
              curls: OPEN,
              spread: 0.55,
            },
            {
              wristX: 0.38,
              wristY: 0.5,
              scale: 0.18,
              rotation: -0.1,
              curls: OPEN,
              spread: 0.55,
            },
          ),
        ),
      }
    case 'DOKTOR':
      return {
        face: 'neutral',
        frames: sequence(8, (t) =>
          frameFromHands(t, {
            wristX: 0.46,
            wristY: 0.52,
            scale: 0.16,
            rotation: 0.4,
            curls: [0.5, 0.08, 0.1, 0.92, 0.92],
            spread: 0.1,
          }),
        ),
      }
    case 'ACİL':
      return {
        face: 'neutral',
        frames: sequence(10, (t) =>
          frameFromHands(t, {
            wristX: 0.5,
            wristY: 0.42 + Math.abs(wave(t * 2)) * 0.05,
            scale: 0.18,
            rotation: 0.05,
            curls: OPEN,
            spread: 0.3,
          }),
        ),
      }
    case 'GİTMEK':
      return {
        face: 'neutral',
        frames: sequence(10, (t) =>
          frameFromHands(t, {
            wristX: 0.52 + t * 0.12,
            wristY: 0.48,
            scale: 0.18,
            rotation: -0.6,
            curls: POINT,
            spread: 0.05,
          }),
        ),
      }
    case 'GELMEK':
      return {
        face: 'neutral',
        frames: sequence(10, (t) =>
          frameFromHands(t, {
            wristX: 0.66 - t * 0.12,
            wristY: 0.48,
            scale: 0.18,
            rotation: 0.8,
            curls: POINT,
            spread: 0.05,
          }),
        ),
      }
    case 'İSTEMEK':
      return {
        face: 'neutral',
        frames: sequence(10, (t) =>
          frameFromHands(t, {
            wristX: 0.64 - t * 0.1,
            wristY: 0.5,
            scale: 0.18,
            rotation: 0.3,
            curls: OPEN,
            spread: 0.4,
          }),
        ),
      }
    case 'SEVMEK':
      return {
        face: 'neutral',
        frames: sequence(8, (t) =>
          frameFromHands(
            t,
            {
              wristX: 0.46,
              wristY: 0.44,
              scale: 0.17,
              rotation: 0.6,
              curls: OPEN,
              spread: 0.2,
            },
            {
              wristX: 0.54,
              wristY: 0.44,
              scale: 0.17,
              rotation: -0.6,
              curls: OPEN,
              spread: 0.2,
            },
          ),
        ),
      }
    case 'YOK':
      return {
        face: 'shake',
        frames: sequence(10, (t) =>
          frameFromHands(
            t,
            {
              wristX: 0.62,
              wristY: 0.5 + t * 0.06,
              scale: 0.18,
              rotation: 0.4,
              curls: OPEN,
              spread: 0.5,
            },
            {
              wristX: 0.38,
              wristY: 0.5 + t * 0.06,
              scale: 0.18,
              rotation: -0.4,
              curls: OPEN,
              spread: 0.5,
            },
          ),
        ),
      }
    default:
      return {
        face: gloss === 'YOK' ? 'shake' : 'neutral',
        frames: sequence(10, (t) =>
          frameFromHands(t, {
            wristX: 0.6,
            wristY: 0.5 + Math.sin(t * Math.PI) * 0.03,
            scale: 0.19,
            rotation: 0.05,
            curls: OPEN,
            spread: 0.45,
          }),
        ),
      }
  }
}

function fingerspellFrames(letters: string[]): FrameObservation[] {
  const frames: FrameObservation[] = []
  letters.forEach((letter, index) => {
    const curls = LETTER_CURLS[letter] ?? OPEN
    for (let step = 0; step < 4; step += 1) {
      frames.push(
        frameFromHands(index + step / 4, {
          wristX: 0.62,
          wristY: 0.46,
          scale: 0.2,
          rotation: 0.05,
          curls,
          spread: 0.15,
        }),
      )
    }
  })
  return frames.length > 0 ? frames : builtinFrames('TAMAM').frames
}

function faceForGloss(gloss: string, fallback: FaceCue = 'neutral'): FaceCue {
  if (gloss === 'SORU' || gloss === 'NASILSIN' || gloss === 'NEREDE') return 'question'
  if (gloss === 'EVET' || gloss === 'ANLADIM' || gloss === 'TEŞEKKÜRLER') return 'nod'
  if (gloss === 'HAYIR' || gloss === 'DEĞİL') return 'shake'
  if (gloss === 'MERHABA' || gloss === 'İYİYİM' || gloss === 'HOŞÇAKAL') return 'smile'
  return fallback
}

export function clipForToken(token: GlossToken, samples: SkeletonSample[]): AvatarClip {
  if (token.kind !== 'fingerspell') {
    const sample = findStudioSample(samples, token.gloss)
    if (sample && sample.source !== 'synthetic-seed') {
      return {
        gloss: token.gloss,
        description: token.description,
        frames: framesForAvatar(sample.frames),
        face: faceForGloss(token.gloss),
        fromStudio: true,
      }
    }
  }

  if (token.kind === 'fingerspell') {
    return {
      gloss: token.gloss,
      description: token.description,
      frames: fingerspellFrames(token.letters ?? []),
      face: 'neutral',
      fromStudio: false,
    }
  }

  const builtin = builtinFrames(token.gloss)
  return {
    gloss: token.gloss,
    description: token.description,
    frames: builtin.frames,
    face: faceForGloss(token.gloss, builtin.face),
    fromStudio: false,
  }
}

export function idleFrame(t: number): FrameObservation {
  const sway = Math.sin(t * Math.PI * 2) * 0.008
  return {
    timestamp: t * 1000,
    hands: [],
    pose: { landmarks: upperBody(landmark(0.32 + sway, 0.64), landmark(0.68 - sway, 0.64)) },
  }
}

export function restFrame(t: number): FrameObservation {
  const sway = Math.sin(t * 1.15) * 0.006
  return frameFromHands(
    t,
    {
      wristX: 0.68 - sway,
      wristY: 0.64,
      scale: 0.16,
      rotation: 0.18,
      curls: OPEN,
      spread: 0.18,
    },
    {
      wristX: 0.32 + sway,
      wristY: 0.64,
      scale: 0.16,
      rotation: -0.18,
      curls: OPEN,
      spread: 0.18,
    },
  )
}
