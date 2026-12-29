import {
  FilesetResolver,
  HandLandmarker,
  PoseLandmarker,
  type HandLandmarkerResult,
} from '@mediapipe/tasks-vision'
import { HAND_MODEL_URL, MEDIAPIPE_WASM, POSE_MODEL_URL } from '../constants'
import type { FrameObservation, HandObservation, Landmark } from '../types'
import { handednessFromMediaPipe } from './handedness'

export type VideoExtractProgress = {
  processed: number
  total: number
  handsDetected: boolean
}

export type VideoExtractResult = {
  frames: FrameObservation[]
  handFrames: number
}

type ImageEngine = {
  detect: (image: HTMLCanvasElement, timestamp: number) => FrameObservation
  close: () => void
}

function toLandmarks(
  points: Array<{ x: number; y: number; z: number; visibility?: number }>,
  visibilityFallback: number,
): Landmark[] {
  return points.map((point) => ({
    x: point.x,
    y: point.y,
    z: point.z,
    visibility: point.visibility ?? visibilityFallback,
  }))
}

function mapHands(result: HandLandmarkerResult): HandObservation[] {
  return result.landmarks.map((landmarks, index) => {
    const category = result.handedness[index]?.[0]
    return {
      handedness: handednessFromMediaPipe(category?.categoryName),
      score: category?.score ?? 0,
      landmarks: toLandmarks(landmarks, 1),
    }
  })
}

async function createWithDelegate<T>(
  factory: (delegate: 'GPU' | 'CPU') => Promise<T>,
): Promise<T> {
  try {
    return await factory('GPU')
  } catch {
    return factory('CPU')
  }
}

async function createImageEngine(): Promise<ImageEngine> {
  const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM)
  const hands = await createWithDelegate((delegate) =>
    HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate },
      runningMode: 'IMAGE',
      numHands: 2,
      minHandDetectionConfidence: 0.35,
      minHandPresenceConfidence: 0.35,
    }),
  )

  let pose: PoseLandmarker | null = null
  try {
    pose = await createWithDelegate((delegate) =>
      PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate },
        runningMode: 'IMAGE',
        numPoses: 1,
        minPoseDetectionConfidence: 0.4,
        minPosePresenceConfidence: 0.4,
      }),
    )
  } catch {
    pose = null
  }

  return {
    detect(image, timestamp) {
      const handResult = hands.detect(image)
      const poseResult = pose?.detect(image)
      return {
        timestamp,
        hands: mapHands(handResult),
        pose: poseResult?.landmarks[0]
          ? { landmarks: toLandmarks(poseResult.landmarks[0], 0) }
          : null,
      }
    },
    close() {
      hands.close()
      pose?.close()
    },
  }
}

function waitForEvent(target: HTMLVideoElement, event: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const onOk = () => {
      cleanup()
      resolve()
    }
    const onErr = () => {
      cleanup()
      reject(new Error('Video okunamadı. MP4, WebM veya MOV deneyin.'))
    }
    const cleanup = () => {
      target.removeEventListener(event, onOk)
      target.removeEventListener('error', onErr)
    }
    target.addEventListener(event, onOk, { once: true })
    target.addEventListener('error', onErr, { once: true })
  })
}

async function loadVideo(file: File): Promise<{ video: HTMLVideoElement; url: string }> {
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.preload = 'auto'
  video.muted = true
  video.playsInline = true
  video.src = url
  video.style.position = 'fixed'
  video.style.left = '-9999px'
  video.style.width = '1px'
  video.style.height = '1px'
  document.body.appendChild(video)
  await waitForEvent(video, 'loadedmetadata')
  if (!Number.isFinite(video.duration) || video.duration === 0) {
    video.currentTime = 1e6
    await waitForEvent(video, 'seeked')
  }
  if (!Number.isFinite(video.duration) || video.duration <= 0 || video.videoWidth === 0) {
    video.remove()
    URL.revokeObjectURL(url)
    throw new Error('Video süresi okunamadı.')
  }
  return { video, url }
}

async function seekVideo(video: HTMLVideoElement, time: number): Promise<void> {
  const target = Math.min(Math.max(time, 0), Math.max(video.duration - 0.001, 0))
  if (Math.abs(video.currentTime - target) < 0.0005 && video.readyState >= 2) return
  const pending = waitForEvent(video, 'seeked')
  video.currentTime = target
  await pending
}

function sampleTimes(start: number, end: number, targetFrames: number): number[] {
  const span = Math.max(end - start, 0.05)
  const count = Math.max(2, targetFrames)
  return Array.from({ length: count }, (_, index) => start + (span * index) / (count - 1))
}

export async function extractVideoLandmarks(
  file: File,
  options: {
    startSec?: number
    endSec?: number
    targetFrames?: number
    onProgress?: (progress: VideoExtractProgress) => void
  } = {},
): Promise<VideoExtractResult> {
  const { video, url } = await loadVideo(file)
  const engine = await createImageEngine()
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) {
    engine.close()
    video.remove()
    URL.revokeObjectURL(url)
    throw new Error('Video karesi çizilemedi.')
  }

  try {
    const duration = video.duration
    const start = Math.min(Math.max(options.startSec ?? 0, 0), duration)
    const end = Math.min(Math.max(options.endSec ?? duration, start + 0.05), duration)
    const times = sampleTimes(start, end, options.targetFrames ?? 16)
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight

    const frames: FrameObservation[] = []
    let handFrames = 0
    for (let index = 0; index < times.length; index += 1) {
      await seekVideo(video, times[index] ?? start)
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
      const frame = engine.detect(canvas, Math.round((times[index] ?? start) * 1000))
      frames.push(frame)
      if (frame.hands.some((hand) => hand.landmarks.length >= 21)) handFrames += 1
      options.onProgress?.({
        processed: index + 1,
        total: times.length,
        handsDetected: handFrames > 0,
      })
      await new Promise((resolve) => window.setTimeout(resolve, 0))
    }

    if (handFrames === 0) {
      throw new Error('Bu videoda el algılanamadı. Ellerin net göründüğü bir kayıt yükleyin.')
    }

    return { frames, handFrames }
  } finally {
    engine.close()
    video.remove()
    URL.revokeObjectURL(url)
  }
}
