import type { FrameObservation, Landmark } from '../types'

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function lerpPoint(a: Landmark, b: Landmark, t: number): Landmark {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
    visibility: lerp(a.visibility ?? 1, b.visibility ?? 1, t),
  }
}

function handOn(frame: FrameObservation, handedness: 'Left' | 'Right') {
  return frame.hands.find((hand) => hand.handedness === handedness)
}

export function interpolateFrames(from: FrameObservation, to: FrameObservation, t: number): FrameObservation {
  const hands = (['Left', 'Right'] as const).flatMap((handedness) => {
    const a = handOn(from, handedness)
    const b = handOn(to, handedness)
    const source = a ?? b
    const target = b ?? a
    if (!source || !target) return []
    return [{
      handedness,
      score: lerp(source.score, target.score, t),
      landmarks: source.landmarks.map((point, pointIndex) =>
        lerpPoint(point, target.landmarks[pointIndex] ?? point, t),
      ),
    }]
  }).filter((hand) => hand.landmarks.length > 0)

  const poseA = from.pose?.landmarks ?? []
  const poseB = to.pose?.landmarks ?? poseA
  const pose =
    poseA.length > 0
      ? { landmarks: poseA.map((point, index) => lerpPoint(point, poseB[index] ?? point, t)) }
      : to.pose

  return {
    timestamp: lerp(from.timestamp, to.timestamp, t),
    hands,
    pose,
  }
}

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t
  const t3 = t2 * t
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
}

function catmullPoint(p0: Landmark, p1: Landmark, p2: Landmark, p3: Landmark, t: number): Landmark {
  return {
    x: catmull(p0.x, p1.x, p2.x, p3.x, t),
    y: catmull(p0.y, p1.y, p2.y, p3.y, t),
    z: catmull(p0.z, p1.z, p2.z, p3.z, t),
    visibility: lerp(p1.visibility ?? 1, p2.visibility ?? 1, t),
  }
}

function frameOr(frames: FrameObservation[], index: number): FrameObservation {
  return frames[Math.min(frames.length - 1, Math.max(0, index))]
}

export function frameAt(frames: FrameObservation[], progress: number): FrameObservation | null {
  return frameAtSpline(frames, progress)
}

export function frameAtSpline(frames: FrameObservation[], progress: number): FrameObservation | null {
  if (frames.length === 0) return null
  if (frames.length === 1) return frames[0]
  const clamped = Math.min(1, Math.max(0, progress))
  const scaled = clamped * (frames.length - 1)
  const index = Math.min(frames.length - 2, Math.floor(scaled))
  const local = scaled - index
  const previous = frameOr(frames, index - 1)
  const current = frames[index]
  const next = frames[index + 1]
  const after = frameOr(frames, index + 2)

  const hands = (['Left', 'Right'] as const).flatMap((handedness) => {
    const a = handOn(previous, handedness) ?? handOn(current, handedness)
    const b = handOn(current, handedness)
    const c = handOn(next, handedness)
    const d = handOn(after, handedness) ?? c
    const source = b ?? c
    const target = c ?? b
    if (!source || !target || !a || !d) return []
    const count = Math.max(source.landmarks.length, target.landmarks.length)
    return [{
      handedness,
      score: lerp(source.score, target.score, local),
      landmarks: Array.from({ length: count }, (_, pointIndex) =>
        catmullPoint(
          a.landmarks[pointIndex] ?? source.landmarks[pointIndex] ?? target.landmarks[0],
          b?.landmarks[pointIndex] ?? source.landmarks[pointIndex] ?? target.landmarks[pointIndex],
          c?.landmarks[pointIndex] ?? target.landmarks[pointIndex] ?? source.landmarks[pointIndex],
          d.landmarks[pointIndex] ?? target.landmarks[pointIndex] ?? source.landmarks[0],
          local,
        ),
      ),
    }]
  }).filter((hand) => hand.landmarks.length > 0)

  const poseA = previous.pose?.landmarks ?? current.pose?.landmarks ?? []
  const poseB = current.pose?.landmarks ?? poseA
  const poseC = next.pose?.landmarks ?? poseB
  const poseD = after.pose?.landmarks ?? poseC
  const pose =
    poseB.length > 0
      ? {
          landmarks: poseB.map((point, pointIndex) =>
            catmullPoint(poseA[pointIndex] ?? point, point, poseC[pointIndex] ?? point, poseD[pointIndex] ?? point, local),
          ),
        }
      : next.pose

  return {
    timestamp: lerp(current.timestamp, next.timestamp, local),
    hands: hands.length > 0 ? hands : interpolateFrames(current, next, local).hands,
    pose,
  }
}
