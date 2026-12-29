import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Atlas Connect post-login reveal: plays the 9:16 brand intro video
 * (public/intro.mp4) with its original audio, ONLY right after signing in.
 * - The user just tapped sign-in, so unmuted playback is tried first.
 * - If the browser blocks it (or playback hasn't started shortly after),
 *   falls back to muted playback and shows a subtle "Sesi Aç" button.
 * - Watchdogs: retry muted playback if still paused; if still stuck, move on.
 * - If the tab is suspended mid-intro and comes back paused/stalled, move on
 *   immediately so there is never a frozen frame.
 * - Hard safety timeout so the intro always transitions into the app.
 */

const FADE_MS = 350
const FADE_LEAD_S = 0.4
const STUCK_MS = 3500
const HARD_FALLBACK_MS = 7500
const ERROR_GRACE_MS = 1200

export function IntroReveal({ onComplete }: { onComplete: () => void }) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const doneRef = useRef(false)
  const fadingRef = useRef(false)
  const onCompleteRef = useRef(onComplete)
  onCompleteRef.current = onComplete
  const timersRef = useRef<number[]>([])
  const [fading, setFading] = useState(false)
  const [needsUnmute, setNeedsUnmute] = useState(false)

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms)
    timersRef.current.push(id)
    return id
  }

  const finish = useCallback(() => {
    if (doneRef.current) return
    doneRef.current = true
    onCompleteRef.current()
  }, [])

  const fadeOut = useCallback(() => {
    if (fadingRef.current || doneRef.current) return
    fadingRef.current = true
    setFading(true)
    later(finish, FADE_MS)
  }, [finish])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    let cancelled = false

    const started = () => !video.paused && video.currentTime > 0

    const playMuted = () => {
      if (cancelled || doneRef.current) return
      video.defaultMuted = true
      video.muted = true
      setNeedsUnmute(true)
      const attempt = video.play()
      if (attempt && typeof attempt.catch === 'function') attempt.catch(() => undefined)
    }

    // Fresh sign-in: try with sound first.
    video.defaultMuted = false
    video.muted = false
    video.volume = 1
    const attempt = video.play()
    if (attempt && typeof attempt.then === 'function') {
      attempt
        .then(() => {
          if (!cancelled && !video.muted) setNeedsUnmute(false)
        })
        .catch(() => playMuted())
    }

    // Never started after 3.5s (slow network / blocked) -> never leave a frozen frame.
    // Buffering alone does not mute the video.
    later(() => {
      if (!started() && !video.ended) fadeOut()
    }, STUCK_MS)

    // Hard safety timeout.
    later(fadeOut, HARD_FALLBACK_MS)

    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      if (fadingRef.current || doneRef.current) return
      if (video.paused || video.readyState < 2) {
        // Resumed with a paused/stalled video: skip straight into the app.
        fadeOut()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pageshow', onVisible)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', onVisible)
      timersRef.current.forEach((id) => window.clearTimeout(id))
      timersRef.current = []
    }
  }, [fadeOut])

  const handleTimeUpdate = () => {
    const video = videoRef.current
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return
    if (video.duration - video.currentTime <= FADE_LEAD_S) fadeOut()
  }

  const unmute = () => {
    const video = videoRef.current
    if (!video) return
    video.defaultMuted = false
    video.muted = false
    video.volume = 1
    const attempt = video.play()
    if (attempt && typeof attempt.catch === 'function') attempt.catch(() => undefined)
    setNeedsUnmute(false)
  }

  return (
    <div
      className={'intro-reveal intro-video-reveal' + (fading ? ' intro-fading' : '')}
      role="presentation"
      onClick={fadeOut}
    >
      <video
        ref={videoRef}
        className="intro-video"
        src={import.meta.env.BASE_URL + 'intro.mp4'}
        autoPlay
        playsInline
        preload="auto"
        disablePictureInPicture
        controls={false}
        onTimeUpdate={handleTimeUpdate}
        onEnded={fadeOut}
        onError={() => later(fadeOut, ERROR_GRACE_MS)}
      />
      {needsUnmute && (
        <button
          type="button"
          className="intro-unmute-pill"
          aria-label="Sesi Aç"
          onClick={(event) => {
            event.stopPropagation()
            unmute()
          }}
        >
          <span aria-hidden="true">🔇</span> Sesi Aç
        </button>
      )}
      <button type="button" className="intro-skip-sr" onClick={fadeOut}>
        Geç
      </button>
    </div>
  )
}
