import type { FrameObservation, Handedness, Landmark, SkeletonSample } from '../types'

export type HandednessSpace = 'anatomical' | 'subject'

export function oppositeHand(side: Handedness): Handedness {
  return side === 'Left' ? 'Right' : 'Left'
}

/**
 * HandLandmarker labels the subject's own left and right hand on an unmirrored frame.
 * The live preview is CSS-mirrored for display only; detection still reads the raw video.
 * A horizontally mirrored input frame inverts those labels, so only mirrored input is swapped.
 */
export function handednessFromMediaPipe(categoryName: string | undefined, inputMirrored = false): Handedness {
  const labeled: Handedness = categoryName === 'Left' ? 'Left' : 'Right'
  return inputMirrored ? oppositeHand(labeled) : labeled
}

export function swapFrameHandedness(frame: FrameObservation): FrameObservation {
  return {
    ...frame,
    hands: frame.hands.map((hand) => ({ ...hand, handedness: oppositeHand(hand.handedness) })),
  }
}

function liveCameraSource(source: SkeletonSample['source']) {
  return source === 'camera' || source === 'video' || source === 'feedback'
}

/**
 * Bring stored samples onto the subject's own left/right labels.
 * Samples saved while live labels were swapped are marked anatomical and need one swap.
 * Older camera samples without that mark already carry raw MediaPipe labels.
 * Demo, seed, and imported frames were authored with the subject's own hands.
 */
export function normalizeStoredSample(sample: SkeletonSample): SkeletonSample {
  if (sample.handednessSpace === 'subject') return sample
  const swappedLive = sample.handednessSpace === 'anatomical' && liveCameraSource(sample.source)
  const frames = swappedLive ? sample.frames.map(swapFrameHandedness) : sample.frames
  return { ...sample, frames, handednessSpace: 'subject' }
}

export function normalizeStoredSamples(samples: SkeletonSample[]): { samples: SkeletonSample[]; changed: boolean } {
  let changed = false
  const next = samples.map((sample) => {
    const normalized = normalizeStoredSample(sample)
    if (normalized !== sample) changed = true
    return normalized
  })
  return { samples: next, changed }
}

function flipX(point: Landmark): Landmark {
  return { ...point, x: 1 - point.x }
}

export function mirrorFrameX(frame: FrameObservation): FrameObservation {
  return {
    timestamp: frame.timestamp,
    hands: frame.hands.map((hand) => ({
      ...hand,
      landmarks: hand.landmarks.map(flipX),
    })),
    pose: frame.pose ? { landmarks: frame.pose.landmarks.map(flipX) } : null,
  }
}

const POSE_MIRROR_PAIRS: Array<[number, number]> = [
  [1, 4],
  [2, 5],
  [3, 6],
  [7, 8],
  [9, 10],
  [11, 12],
  [13, 14],
  [15, 16],
  [17, 18],
  [19, 20],
  [21, 22],
  [23, 24],
  [25, 26],
  [27, 28],
  [29, 30],
  [31, 32],
]

/**
 * Horizontal mirror of a signing frame: flip image x, then swap left and right
 * hands and pose sides so the opposite hand performs the same sign.
 */
export function mirrorSigningFrame(frame: FrameObservation): FrameObservation {
  const hands = frame.hands.map((hand) => ({
    ...hand,
    handedness: oppositeHand(hand.handedness),
    landmarks: hand.landmarks.map(flipX),
  }))

  if (!frame.pose) {
    return { timestamp: frame.timestamp, hands, pose: null }
  }

  const landmarks = frame.pose.landmarks.map(flipX)
  for (const [left, right] of POSE_MIRROR_PAIRS) {
    const leftPoint = landmarks[left]
    const rightPoint = landmarks[right]
    if (!leftPoint || !rightPoint) continue
    landmarks[left] = rightPoint
    landmarks[right] = leftPoint
  }

  return { timestamp: frame.timestamp, hands, pose: { landmarks } }
}

/**
 * Built-in avatar clips are authored in mirror space (right hand on the image right).
 * Live camera and imported frames keep unmirrored image coordinates, where the right hand
 * sits on the image left. The avatar rig expects mirror space, so those clips are flipped
 * only for playback.
 */
export function usesAnatomicalImageX(frames: FrameObservation[]): boolean {
  let anatomical = 0
  let mirrored = 0
  for (const frame of frames) {
    for (const hand of frame.hands) {
      const x = hand.landmarks[0]?.x
      if (x == null) continue
      if (hand.handedness === 'Right') {
        if (x < 0.47) anatomical += 1
        else if (x > 0.53) mirrored += 1
      } else if (x > 0.53) anatomical += 1
      else if (x < 0.47) mirrored += 1
    }
  }
  return anatomical > mirrored
}

export function framesForAvatar(frames: FrameObservation[]): FrameObservation[] {
  if (!usesAnatomicalImageX(frames)) return frames
  return frames.map(mirrorFrameX)
}
