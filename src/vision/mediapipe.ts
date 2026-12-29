import {
  FilesetResolver,
  HandLandmarker,
  PoseLandmarker,
  type HandLandmarkerResult,
  type PoseLandmarkerResult,
} from '@mediapipe/tasks-vision'
import { HAND_MODEL_URL, MEDIAPIPE_WASM, POSE_MODEL_URL } from '../constants'
import { isAppleMobile } from '../device'
import type { FrameObservation, HandObservation, Landmark } from '../types'
import { handednessFromMediaPipe } from './handedness'

export type VisionEngine = {
  detect: (video: HTMLVideoElement, timestamp: number, options?: { pose?: boolean }) => FrameObservation
  close: () => void
  handReady: boolean
  poseReady: boolean
  delegate: 'GPU' | 'CPU'
}

function toHandLandmarks(
  points: Array<{ x: number; y: number; z: number; visibility?: number }>,
): Landmark[] {
  return points.map((point) => ({
    x: point.x,
    y: point.y,
    z: point.z,
    // HandLandmarker does not predict visibility; Tasks Vision fills 0.
    visibility: 1,
  }))
}

function toPoseLandmarks(
  points: Array<{ x: number; y: number; z: number; visibility?: number }>,
): Landmark[] {
  return points.map((point) => ({
    x: point.x,
    y: point.y,
    z: point.z,
    visibility: point.visibility,
  }))
}

function mapHands(result: HandLandmarkerResult): HandObservation[] {
  return result.landmarks.map((landmarks, index) => {
    const category = result.handedness[index]?.[0]
    return {
      handedness: handednessFromMediaPipe(category?.categoryName),
      score: category?.score ?? 0,
      landmarks: toHandLandmarks(landmarks),
    }
  })
}

async function createWithDelegate<T>(
  factory: (delegate: 'GPU' | 'CPU') => Promise<T>,
): Promise<{ instance: T; delegate: 'GPU' | 'CPU' }> {
  // iPhone Safari often fails or stalls on the MediaPipe GPU delegate.
  const order: Array<'GPU' | 'CPU'> = isAppleMobile() ? ['CPU', 'GPU'] : ['GPU', 'CPU']
  let lastError: unknown
  for (const delegate of order) {
    try {
      return { instance: await factory(delegate), delegate }
    } catch (error) {
      lastError = error
    }
  }
  throw lastError instanceof Error ? lastError : new Error('MediaPipe modeli yüklenemedi')
}

export async function createVisionEngine(): Promise<VisionEngine> {
  const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM)

  let hands: HandLandmarker
  let handDelegate: 'GPU' | 'CPU' = 'CPU'
  try {
    const created = await createWithDelegate((delegate) =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.35,
        minHandPresenceConfidence: 0.35,
        minTrackingConfidence: 0.35,
      }),
    )
    hands = created.instance
    handDelegate = created.delegate
  } catch (error) {
    const message = error instanceof Error ? error.message : 'HandLandmarker yüklenemedi'
    throw new Error(`El iskelet modeli yüklenemedi: ${message}`)
  }

  let pose: PoseLandmarker | null = null
  try {
    const created = await createWithDelegate((delegate) =>
      PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.4,
        minPosePresenceConfidence: 0.4,
        minTrackingConfidence: 0.4,
      }),
    )
    pose = created.instance
  } catch {
    pose = null
  }

  let lastTimestamp = 0
  let lastPose: FrameObservation['pose'] = null

  return {
    handReady: true,
    poseReady: pose !== null,
    delegate: handDelegate,
    detect(video, timestamp, options) {
      const safeTimestamp = timestamp <= lastTimestamp ? lastTimestamp + 1 : timestamp
      lastTimestamp = safeTimestamp
      const handResult = hands.detectForVideo(video, safeTimestamp)
      const runPose = options?.pose !== false
      if (pose && runPose) {
        const poseResult: PoseLandmarkerResult = pose.detectForVideo(video, safeTimestamp)
        lastPose = poseResult.landmarks[0] ? { landmarks: toPoseLandmarks(poseResult.landmarks[0]) } : null
      }
      return {
        timestamp: safeTimestamp,
        hands: mapHands(handResult),
        pose: lastPose,
      }
    },
    close() {
      hands.close()
      pose?.close()
    },
  }
}
