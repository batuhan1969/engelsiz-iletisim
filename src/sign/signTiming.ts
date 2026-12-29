import type { FrameObservation } from '../types'
import { frameAtSpline, interpolateFrames } from './interpolate'

export type SignPhase = 'prep' | 'stroke' | 'hold' | 'link'

export const SIGN_PHASES = {
  prep: 0.22,
  stroke: 0.28,
  hold: 0.35,
  link: 0.15,
} as const

const BASE_DURATION = 1.45

export function signDuration(speed: number): number {
  return BASE_DURATION / Math.max(0.25, speed)
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}

export function easeInOutQuint(t: number): number {
  const x = clamp01(t)
  return x < 0.5 ? 16 * x ** 5 : 1 - (-2 * x + 2) ** 5 / 2
}

export function hermite(t: number): number {
  const x = clamp01(t)
  return x * x * (3 - 2 * x)
}

function clamp01(t: number): number {
  return Math.min(1, Math.max(0, t))
}

export function phaseAt(progress: number): { phase: SignPhase; local: number } {
  const t = clamp01(progress)
  const prepEnd = SIGN_PHASES.prep
  const strokeEnd = prepEnd + SIGN_PHASES.stroke
  const holdEnd = strokeEnd + SIGN_PHASES.hold
  if (t < prepEnd) return { phase: 'prep', local: t / SIGN_PHASES.prep }
  if (t < strokeEnd) return { phase: 'stroke', local: (t - prepEnd) / SIGN_PHASES.stroke }
  if (t < holdEnd) return { phase: 'hold', local: (t - strokeEnd) / SIGN_PHASES.hold }
  return { phase: 'link', local: (t - holdEnd) / SIGN_PHASES.link }
}

export function strokeEntry(apex: number): number {
  return Math.min(0.2, Math.max(0.08, apex * 0.28))
}

export function findApex(frames: FrameObservation[]): number {
  if (frames.length <= 1) return 0
  let best = 0.62
  let score = -Infinity
  frames.forEach((frame, index) => {
    let value = 0
    for (const hand of frame.hands) {
      const wrist = hand.landmarks[0]
      const tip = hand.landmarks[12]
      if (!wrist) continue
      value += (1 - wrist.y) * 2.2
      if (tip) value += Math.hypot(tip.x - wrist.x, tip.y - wrist.y)
    }
    if (value > score) {
      score = value
      best = index / (frames.length - 1)
    }
  })
  return Math.min(0.84, Math.max(0.32, best))
}

function holdMicro(frame: FrameObservation, time: number): FrameObservation {
  const breath = Math.sin(time * 1.7) * 0.0035
  const sway = Math.sin(time * 1.15) * 0.0025
  const drift = (point: { x: number; y: number; z: number; visibility?: number }) => ({
    ...point,
    x: point.x + sway,
    y: point.y + breath,
  })
  return {
    timestamp: frame.timestamp,
    hands: frame.hands.map((hand) => ({
      ...hand,
      landmarks: hand.landmarks.map(drift),
    })),
    pose: frame.pose ? { landmarks: frame.pose.landmarks.map(drift) } : null,
  }
}

function posedHands(frame: FrameObservation | null | undefined, fallback: FrameObservation): FrameObservation {
  if (frame && frame.hands.length > 0) return frame
  return fallback
}

export function frameForSign(
  frames: FrameObservation[],
  progress: number,
  apex: number,
  time: number,
  nextFrames: FrameObservation[] = [],
  options: { from?: FrameObservation | null; rest?: FrameObservation | null } = {},
): { frame: FrameObservation | null; phase: SignPhase } {
  if (frames.length === 0) return { frame: null, phase: 'prep' }
  const { phase, local } = phaseAt(progress)
  const rest = options.rest ?? frameAtSpline(frames, 0)
  if (!rest) return { frame: null, phase }
  const entry = strokeEntry(apex)
  const entryFrame = frameAtSpline(frames, entry)
  if (!entryFrame) return { frame: null, phase }

  if (phase === 'prep') {
    const source = posedHands(options.from, rest)
    const risen = interpolateFrames(source, entryFrame, easeInOutCubic(local))
    return { frame: local > 0.78 ? holdMicro(risen, time) : risen, phase }
  }
  if (phase === 'stroke') {
    const clipT = entry + (apex - entry) * easeInOutQuint(local)
    return { frame: frameAtSpline(frames, clipT), phase }
  }
  const apexFrame = frameAtSpline(frames, apex)
  if (!apexFrame) return { frame: null, phase }
  if (phase === 'hold') return { frame: holdMicro(apexFrame, time), phase }

  if (nextFrames.length > 0) {
    const nextEntry = frameAtSpline(nextFrames, strokeEntry(findApex(nextFrames)))
    if (nextEntry) return { frame: interpolateFrames(apexFrame, nextEntry, hermite(local)), phase }
  }
  const returning = interpolateFrames(apexFrame, posedHands(rest, rest), easeInOutCubic(local) * 0.62)
  return { frame: returning, phase }
}

type EuroState = { x: number; dx: number; t: number }

function alpha(dt: number, cutoff: number): number {
  const tau = 1 / (2 * Math.PI * cutoff)
  return 1 / (1 + tau / dt)
}

export class OneEuro {
  private readonly state = new Map<string, EuroState>()

  private readonly minCutoff: number
  private readonly beta: number
  private readonly dCutoff: number

  constructor(minCutoff = 1.15, beta = 0.018, dCutoff = 1) {
    this.minCutoff = minCutoff
    this.beta = beta
    this.dCutoff = dCutoff
  }

  reset(): void {
    this.state.clear()
  }

  forget(prefix: string): void {
    for (const key of [...this.state.keys()]) {
      if (key.startsWith(prefix)) this.state.delete(key)
    }
  }

  filter(key: string, value: number, time: number): number {
    const previous = this.state.get(key)
    if (!previous) {
      this.state.set(key, { x: value, dx: 0, t: time })
      return value
    }
    const dt = Math.max(1 / 120, time - previous.t)
    const dx = (value - previous.x) / dt
    const edx = previous.dx + (dx - previous.dx) * alpha(dt, this.dCutoff)
    const cutoff = this.minCutoff + this.beta * Math.abs(edx)
    const filtered = previous.x + (value - previous.x) * alpha(dt, cutoff)
    this.state.set(key, { x: filtered, dx: edx, t: time })
    return filtered
  }
}
