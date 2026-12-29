import { useCallback, useEffect, useRef, useState } from 'react'
import { SEQUENCE_WINDOW } from '../constants'
import { createDemoStream } from '../data/synthetic'
import { isMobileClient } from '../device'
import type { FrameObservation, VisionMode } from '../types'
import { createVisionEngine, type VisionEngine } from '../vision/mediapipe'
import { drawDemoBackdrop, drawSkeleton } from '../vision/overlay'

export type VisionStatus = {
  mode: VisionMode
  ready: boolean
  message: string
  hands: number
  handLandmarks: number
  demoLabel: string | null
}

export function useVision(active: boolean, showSkeleton = true) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const latestFrameRef = useRef<FrameObservation | null>(null)
  const windowRef = useRef<FrameObservation[]>([])
  const engineRef = useRef<VisionEngine | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const rafRef = useRef<number>(0)
  const demoRef = useRef(createDemoStream())
  const modeRef = useRef<VisionMode>('idle')
  const startGenRef = useRef(0)
  const showSkeletonRef = useRef(showSkeleton)
  const startLoopRef = useRef<() => void>(() => {})

  const [status, setStatus] = useState<VisionStatus>({
    mode: 'idle',
    ready: false,
    message: 'Kamera hazırlanıyor…',
    hands: 0,
    handLandmarks: 0,
    demoLabel: null,
  })

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  const clearFrames = useCallback(() => {
    latestFrameRef.current = null
    windowRef.current = []
  }, [])

  const pushFrame = useCallback((frame: FrameObservation) => {
    latestFrameRef.current = frame
    const next = [...windowRef.current, frame]
    windowRef.current = next.length > SEQUENCE_WINDOW ? next.slice(next.length - SEQUENCE_WINDOW) : next
  }, [])

  const draw = useCallback((frame: FrameObservation | null, demo: boolean) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const width = canvas.width
    const height = canvas.height
    if (demo) drawDemoBackdrop(ctx, width, height)
    else ctx.clearRect(0, 0, width, height)
    if (showSkeletonRef.current) drawSkeleton(ctx, frame, width, height)
  }, [])

  useEffect(() => {
    showSkeletonRef.current = showSkeleton
  }, [showSkeleton])

  const startDemo = useCallback((reason: string) => {
    startGenRef.current += 1
    stopTracks()
    clearFrames()
    modeRef.current = 'demo'
    demoRef.current = createDemoStream()
    startLoopRef.current()
    setStatus({
      mode: 'demo',
      ready: true,
      message: reason,
      hands: 0,
      handLandmarks: 0,
      demoLabel: null,
    })
  }, [clearFrames, stopTracks])

  const startCamera = useCallback(async () => {
    const generation = ++startGenRef.current
    setStatus((current) => ({
      ...current,
      ready: false,
      message: 'Kamera ve iskelet modelleri yükleniyor…',
    }))

    try {
      if (!engineRef.current) {
        engineRef.current = await createVisionEngine()
      }
      if (generation !== startGenRef.current) return
      const mobile = isMobileClient()
      const stream = await navigator.mediaDevices.getUserMedia({
        video: mobile
          ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } }
          : { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } },
        audio: false,
      })
      if (generation !== startGenRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      streamRef.current = stream
      const video = videoRef.current
      if (!video) throw new Error('Video öğesi bulunamadı')
      video.srcObject = stream
      await video.play()
      if (generation !== startGenRef.current) {
        stopTracks()
        return
      }
      modeRef.current = 'camera'
      startLoopRef.current()
      const engine = engineRef.current
      setStatus({
        mode: 'camera',
        ready: true,
        message: engine?.handReady
          ? `Canlı kamera açık · 21 noktalı el modeli hazır (${engine.delegate})`
          : 'Canlı kamera açık · el modeli yok, yalnızca vücut iskeleti',
        hands: 0,
        handLandmarks: 0,
        demoLabel: null,
      })
    } catch (error) {
      if (generation !== startGenRef.current) return
      const detail = error instanceof Error ? error.message : ''
      stopTracks()
      clearFrames()
      modeRef.current = 'idle'
      setStatus({
        mode: 'idle',
        ready: false,
        message: detail.includes('El iskelet modeli')
          ? `${detail} Demo modunu elle başlatabilirsiniz.`
          : 'Kamera kapalı. Kamerayı açın veya Demo modunu başlatın.',
        hands: 0,
        handLandmarks: 0,
        demoLabel: null,
      })
    }
  }, [clearFrames, stopTracks])

  useEffect(() => {
    if (!active) {
      startGenRef.current += 1
      cancelAnimationFrame(rafRef.current)
      stopTracks()
      clearFrames()
      modeRef.current = 'idle'
      setStatus({
        mode: 'idle',
        ready: false,
        message: 'Kamera kapalı. Kamerayı açın veya Demo modunu başlatın.',
        hands: 0,
        handLandmarks: 0,
        demoLabel: null,
      })
      return
    }

    let cancelled = false
    let lastDetectAt = 0
    let detectCount = 0
    let lastStatusAt = 0
    const mobile = isMobileClient()
    const detectInterval = mobile ? 50 : 33
    const poseEvery = mobile ? 4 : 2

    const stopLoop = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }

    const loop = () => {
      if (cancelled || document.hidden) {
        rafRef.current = 0
        return
      }
      const canvas = canvasRef.current
      const video = videoRef.current
      if (canvas) {
        const cssWidth = canvas.clientWidth || 640
        const cssHeight = canvas.clientHeight || 480
        const maxWidth = mobile ? 640 : 960
        const scale = Math.min(1, maxWidth / cssWidth)
        const width = Math.max(1, Math.round(cssWidth * scale))
        const height = Math.max(1, Math.round(cssHeight * scale))
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width
          canvas.height = height
        }
      }

      const now = performance.now()
      const due = now - lastDetectAt >= detectInterval

      if (modeRef.current === 'demo' && due) {
        lastDetectAt = now
        const cue = demoRef.current.next()
        pushFrame(cue.frame)
        draw(cue.frame, true)
        if (now - lastStatusAt > 180) {
          lastStatusAt = now
          setStatus((current) =>
            current.hands === cue.frame.hands.length && current.demoLabel === cue.label
              ? current
              : {
                  ...current,
                  hands: cue.frame.hands.length,
                  handLandmarks: cue.frame.hands[0]?.landmarks.length ?? 0,
                  demoLabel: cue.label,
                },
          )
        }
      } else if (modeRef.current === 'camera' && video && engineRef.current && video.readyState >= 2) {
        try {
          if (due) {
            lastDetectAt = now
            detectCount += 1
            const frame = engineRef.current.detect(video, now, { pose: detectCount % poseEvery === 1 })
            pushFrame(frame)
            draw(frame, false)
            const landmarkCount = frame.hands[0]?.landmarks.length ?? 0
            if (now - lastStatusAt > 180) {
              lastStatusAt = now
              setStatus((current) =>
                current.hands === frame.hands.length && current.handLandmarks === landmarkCount
                  ? current
                  : {
                      ...current,
                      hands: frame.hands.length,
                      handLandmarks: landmarkCount,
                      message:
                        frame.hands.length > 0
                          ? `Canlı kamera açık · ${landmarkCount} noktalı el iskeleti`
                          : 'Canlı kamera açık · el bekleniyor',
                    },
              )
            }
          } else if (latestFrameRef.current) {
            draw(latestFrameRef.current, false)
          }
        } catch {
          stopTracks()
          clearFrames()
          modeRef.current = 'idle'
          setStatus({
            mode: 'idle',
            ready: false,
            message: 'İskelet algılama durdu. Kamerayı açın veya Demo modunu başlatın.',
            hands: 0,
            handLandmarks: 0,
            demoLabel: null,
          })
          rafRef.current = 0
          return
        }
      }

      if (modeRef.current === 'camera' || modeRef.current === 'demo') {
        rafRef.current = requestAnimationFrame(loop)
      } else {
        rafRef.current = 0
      }
    }

    const startLoop = () => {
      if (cancelled || document.hidden || rafRef.current) return
      if (modeRef.current !== 'camera' && modeRef.current !== 'demo') return
      rafRef.current = requestAnimationFrame(loop)
    }

    const onVisibility = () => {
      if (document.hidden) stopLoop()
      else startLoop()
    }

    startLoopRef.current = startLoop
    document.addEventListener('visibilitychange', onVisibility)
    void startCamera().then(() => {
      if (!cancelled) startLoop()
    })

    return () => {
      cancelled = true
      startLoopRef.current = () => {}
      document.removeEventListener('visibilitychange', onVisibility)
      stopLoop()
      stopTracks()
    }
  }, [active, clearFrames, draw, pushFrame, startCamera, startDemo, stopTracks])

  useEffect(() => {
    return () => {
      engineRef.current?.close()
      engineRef.current = null
    }
  }, [])

  return {
    videoRef,
    canvasRef,
    latestFrameRef,
    windowRef,
    status,
    startCamera,
    startDemo: () => startDemo('Demo iskelet akışı elle başlatıldı.'),
  }
}
