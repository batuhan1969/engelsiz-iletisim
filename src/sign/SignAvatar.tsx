import { useCallback, useEffect, useRef, useState } from 'react'
import { cappedPixelRatio } from '../device'
import type { FrameObservation } from '../types'
import { drawHumanFallback } from './drawHumanFallback'
import { drawSkeletonAvatar } from './drawSkeleton'
import { HumanAvatar3D, type AvatarFraming, type HumanAvatarHandle } from './HumanAvatar3D'
import { interpolateFrames } from './interpolate'
import { restFrame, type FaceCue } from './motions'
import { easeInOutCubic, findApex, frameForSign, signDuration, type SignPhase } from './signTiming'

type AvatarView = 'human' | 'skeleton'

const SPEEDS = [0.5, 0.75, 1] as const

type SignAvatarProps = {
  frames: FrameObservation[]
  nextFrames?: FrameObservation[]
  playing: boolean
  speed: number
  face: FaceCue
  gloss?: string
  resetKey: string
  onProgress?: (progress: number) => void
  onEnded?: () => void
  onSpeedChange?: (speed: number) => void
  onReplay?: () => void
  showTools?: boolean
}

function webglAvailable() {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

export function SignAvatar({
  frames,
  nextFrames = [],
  playing,
  speed,
  face,
  gloss = '',
  resetKey,
  onProgress,
  onEnded,
  onSpeedChange,
  onReplay,
  showTools = true,
}: SignAvatarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const humanRef = useRef<HumanAvatarHandle | null>(null)
  const progressRef = useRef(0)
  const endedRef = useRef(false)
  const framesRef = useRef(frames)
  const nextFramesRef = useRef(nextFrames)
  const apexRef = useRef(findApex(frames))
  const playingRef = useRef(playing)
  const speedRef = useRef(speed)
  const faceRef = useRef(face)
  const glossRef = useRef(gloss)
  const onProgressRef = useRef(onProgress)
  const onEndedRef = useRef(onEnded)
  const lastFrameRef = useRef<FrameObservation | null>(null)
  const riseFromRef = useRef<FrameObservation | null>(null)
  const settleRef = useRef(1)
  const viewRef = useRef<AvatarView>('human')
  const fallbackRef = useRef(false)
  const phaseRef = useRef<SignPhase>('prep')
  const wasPlayingRef = useRef(playing)
  const [view, setView] = useState<AvatarView>('human')
  const [framing, setFraming] = useState<AvatarFraming>('hands')
  const [fallback, setFallback] = useState(() => !webglAvailable())
  const [phase, setPhase] = useState<SignPhase>('prep')

  viewRef.current = view
  fallbackRef.current = fallback

  const handleFail = useCallback(() => setFallback(true), [])

  useEffect(() => {
    framesRef.current = frames
    nextFramesRef.current = nextFrames
    apexRef.current = findApex(frames)
    playingRef.current = playing
    speedRef.current = speed
    faceRef.current = face
    glossRef.current = gloss
    onProgressRef.current = onProgress
    onEndedRef.current = onEnded
    if (!playing && wasPlayingRef.current) settleRef.current = 0
    wasPlayingRef.current = playing
  }, [face, frames, gloss, nextFrames, onEnded, onProgress, playing, speed])

  useEffect(() => {
    progressRef.current = 0
    endedRef.current = false
    riseFromRef.current = lastFrameRef.current
    settleRef.current = 1
    phaseRef.current = 'prep'
    setPhase('prep')
  }, [resetKey])

  useEffect(() => {
    let raf = 0
    let last = performance.now()

    const tick = (now: number) => {
      if (document.hidden) {
        raf = 0
        return
      }
      const dt = Math.min(0.08, (now - last) / 1000)
      last = now
      const activeFrames = framesRef.current
      if (playingRef.current && activeFrames.length > 0) {
        const duration = signDuration(speedRef.current)
        progressRef.current = Math.min(1, progressRef.current + dt / duration)
        onProgressRef.current?.(progressRef.current)
        if (progressRef.current >= 1 && !endedRef.current) {
          endedRef.current = true
          onEndedRef.current?.()
        }
      }

      const rest = restFrame(now / 1000)
      const timed =
        playingRef.current && activeFrames.length > 0
          ? frameForSign(activeFrames, progressRef.current, apexRef.current, now / 1000, nextFramesRef.current, {
              from: riseFromRef.current,
              rest,
            })
          : { frame: null, phase: phaseRef.current }
      if (timed.phase !== phaseRef.current) {
        phaseRef.current = timed.phase
        setPhase(timed.phase)
      }

      let frame = timed.frame
      if (!frame) {
        settleRef.current = Math.min(1, settleRef.current + dt / 0.52)
        const from = lastFrameRef.current?.hands.length ? lastFrameRef.current : rest
        frame =
          settleRef.current >= 1
            ? rest
            : interpolateFrames(from, rest, easeInOutCubic(settleRef.current))
      }
      if (frame) lastFrameRef.current = frame

      if (frame) {
        if (viewRef.current === 'human' && !fallbackRef.current) {
          humanRef.current?.render(frame, faceRef.current, now / 1000, glossRef.current, {
            phase: playingRef.current ? phaseRef.current : 'prep',
            playing: playingRef.current,
          })
        } else {
          const canvas = canvasRef.current
          if (canvas) {
            const dpr = cappedPixelRatio()
            const width = canvas.clientWidth || 480
            const height = canvas.clientHeight || 360
            if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
              canvas.width = Math.round(width * dpr)
              canvas.height = Math.round(height * dpr)
            }
            const ctx = canvas.getContext('2d')
            if (ctx) {
              ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
              if (viewRef.current === 'skeleton') drawSkeletonAvatar(ctx, frame, width, height, faceRef.current, now / 1000)
              else drawHumanFallback(ctx, frame, width, height, faceRef.current, now / 1000)
            }
          }
        }
      }
      raf = window.requestAnimationFrame(tick)
    }

    const onVisibility = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(raf)
        raf = 0
        return
      }
      if (!raf) {
        last = performance.now()
        raf = window.requestAnimationFrame(tick)
      }
    }

    document.addEventListener('visibilitychange', onVisibility)
    raf = window.requestAnimationFrame(tick)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.cancelAnimationFrame(raf)
    }
  }, [])

  const emphasizing = playing && phase === 'hold' && Boolean(gloss)

  return (
    <div className="avatar-stage">
      {showTools ? (
        <div className="avatar-mode" role="group" aria-label="Avatar görünümü">
          <button type="button" className={view === 'human' ? 'active' : ''} onClick={() => setView('human')}>
            3D İnsan
          </button>
          <button type="button" className={view === 'skeleton' ? 'active' : ''} onClick={() => setView('skeleton')}>
            İskelet
          </button>
        </div>
      ) : null}
      <div className="avatar-viewport" data-phase={playing ? phase : 'idle'} data-playing={playing ? '1' : '0'}>
        {view === 'human' && !fallback ? (
          <HumanAvatar3D ref={humanRef} onFail={handleFail} framing={framing} />
        ) : (
          <canvas ref={canvasRef} className="avatar-canvas" aria-label="İşaret dili avatarı" />
        )}
      </div>
      {playing && gloss ? (
        <div className={`avatar-word ${emphasizing ? 'apex' : ''}`} aria-live="polite">
          {gloss}
        </div>
      ) : null}
      {showTools ? (
      <div className="avatar-tools">
        <div className="avatar-pills" role="group" aria-label="Kamera kadrajı">
          <button
            type="button"
            className={framing === 'hands' ? 'active' : ''}
            aria-pressed={framing === 'hands'}
            onClick={() => setFraming('hands')}
          >
            El Odaklı
            <small>Yakın Plan</small>
          </button>
          <button
            type="button"
            className={framing === 'portrait' ? 'active' : ''}
            aria-pressed={framing === 'portrait'}
            onClick={() => setFraming('portrait')}
          >
            Portre
          </button>
        </div>
        <div className="avatar-pills" role="group" aria-label="Oynatma hızı">
          {SPEEDS.map((value) => (
            <button
              key={value}
              type="button"
              className={speed === value ? 'active' : ''}
              aria-pressed={speed === value}
              onClick={() => onSpeedChange?.(value)}
            >
              {value}x
            </button>
          ))}
          <button type="button" className="avatar-replay" onClick={() => onReplay?.()} disabled={!onReplay}>
            Tekrar Oynat
          </button>
        </div>
      </div>
      ) : null}
    </div>
  )
}
