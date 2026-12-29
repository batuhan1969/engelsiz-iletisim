import { useEffect, useRef } from 'react'
import { isSpeaking } from '../speech/tts'

const BAR_COUNT = 28

export function Waveform({ live, intensity }: { live: boolean; intensity: number }) {
  const barsRef = useRef<Array<HTMLSpanElement | null>>([])

  useEffect(() => {
    let frame = 0
    let raf = 0
    const tick = () => {
      if (document.hidden) {
        raf = 0
        return
      }
      frame += 1
      const speaking = isSpeaking()
      const energy = speaking ? 0.95 : live ? 0.28 + intensity * 0.7 : 0.12
      for (let i = 0; i < BAR_COUNT; i += 1) {
        const bar = barsRef.current[i]
        if (!bar) continue
        const center = 1 - Math.abs(i - (BAR_COUNT - 1) / 2) / ((BAR_COUNT - 1) / 2)
        const wave = Math.sin(frame / 8 + i * 0.45) * 0.5 + 0.5
        const height = 10 + center * 34 * energy * (0.45 + wave * 0.55)
        bar.style.height = `${height}px`
      }
      raf = window.requestAnimationFrame(tick)
    }
    const onVisibility = () => {
      if (!document.hidden && !raf) raf = window.requestAnimationFrame(tick)
    }
    document.addEventListener('visibilitychange', onVisibility)
    raf = window.requestAnimationFrame(tick)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.cancelAnimationFrame(raf)
    }
  }, [live, intensity])

  return (
    <div className="waveform" aria-hidden="true">
      {Array.from({ length: BAR_COUNT }, (_, index) => (
        <span
          key={index}
          ref={(node) => {
            barsRef.current[index] = node
          }}
        />
      ))}
    </div>
  )
}
