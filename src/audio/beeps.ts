let audioContext: AudioContext | null = null

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!audioContext) audioContext = new Ctor()
  return audioContext
}

export async function unlockAudio(): Promise<void> {
  const context = getContext()
  if (context?.state === 'suspended') await context.resume()
}

function tone(frequency: number, durationMs: number, gainValue = 0.05): void {
  const context = getContext()
  if (!context) return
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = 'sine'
  oscillator.frequency.value = frequency
  gain.gain.value = gainValue
  oscillator.connect(gain)
  gain.connect(context.destination)
  const now = context.currentTime
  oscillator.start(now)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000)
  oscillator.stop(now + durationMs / 1000 + 0.02)
}

export function beepTick(): void {
  tone(660, 120, 0.045)
}

export function beepRecordStart(): void {
  tone(880, 180, 0.06)
}

export function beepSaved(): void {
  tone(523, 110, 0.05)
  window.setTimeout(() => tone(784, 160, 0.05), 120)
}
