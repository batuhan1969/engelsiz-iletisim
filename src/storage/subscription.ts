import { useEffect, useState } from 'react'

/**
 * 3-day full-access free trial + subscription state (preview / test mode).
 * No real payment is processed; plan activation is a local preview switch.
 */

export const SUBSCRIPTION_KEY = 'engelsiz.subscription.v1'
export const SUBSCRIPTION_EVENT = 'engelsiz-subscription-changed'
export const TRIAL_MS = 72 * 3600 * 1000

export type SubscriptionStatus = 'trial' | 'bireysel' | 'kurumsal' | 'expired'

export type SubscriptionState = {
  status: SubscriptionStatus
  trialStartedAt: number
  activatedAt?: number
  licenseCode?: string
}

function read(): SubscriptionState | null {
  try {
    const raw = localStorage.getItem(SUBSCRIPTION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SubscriptionState>
    if (!parsed || typeof parsed.trialStartedAt !== 'number') return null
    const status = parsed.status
    if (status !== 'trial' && status !== 'bireysel' && status !== 'kurumsal' && status !== 'expired') return null
    return {
      status,
      trialStartedAt: parsed.trialStartedAt,
      activatedAt: typeof parsed.activatedAt === 'number' ? parsed.activatedAt : undefined,
      licenseCode: typeof parsed.licenseCode === 'string' ? parsed.licenseCode : undefined,
    }
  } catch {
    return null
  }
}

function write(state: SubscriptionState): void {
  try {
    localStorage.setItem(SUBSCRIPTION_KEY, JSON.stringify(state))
  } catch {
    // storage unavailable
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SUBSCRIPTION_EVENT))
}

/** Start the 72h trial on first sign-in / first launch after sign-in. Never restarts an existing trial. */
export function ensureTrialStarted(): SubscriptionState {
  const existing = read()
  if (existing) return existing
  const fresh: SubscriptionState = { status: 'trial', trialStartedAt: Date.now() }
  write(fresh)
  return fresh
}

export function loadSubscription(): SubscriptionState {
  return ensureTrialStarted()
}

export function trialEndsAt(state: SubscriptionState): number {
  return state.trialStartedAt + TRIAL_MS
}

export function remainingMs(state: SubscriptionState, now = Date.now()): number {
  return Math.max(0, trialEndsAt(state) - now)
}

export function isTrialExpired(state: SubscriptionState, now = Date.now()): boolean {
  return state.status === 'trial' && now > trialEndsAt(state)
}

/** Effective status, turning an elapsed trial into 'expired'. */
export function effectiveStatus(state: SubscriptionState, now = Date.now()): SubscriptionStatus {
  if (state.status === 'trial' && now > trialEndsAt(state)) return 'expired'
  return state.status
}

export function formatRemaining(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60000))
  const days = Math.floor(totalMinutes / (60 * 24))
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60)
  const minutes = totalMinutes % 60
  if (days > 0) return days + ' gün ' + hours + ' saat'
  if (hours > 0) return minutes > 0 ? hours + ' saat ' + minutes + ' dk' : hours + ' saat'
  return Math.max(1, minutes) + ' dk'
}

export function badgeLabel(state: SubscriptionState, now = Date.now()): string {
  const status = effectiveStatus(state, now)
  if (status === 'bireysel') return 'Bireysel'
  if (status === 'kurumsal') return 'Kurumsal'
  if (status === 'expired') return 'Deneme bitti'
  const ms = remainingMs(state, now)
  const hoursTotal = Math.ceil(ms / 3600000)
  if (hoursTotal >= 24) return 'Deneme: ' + Math.ceil(ms / 86400000) + ' gün kaldı'
  return 'Deneme: ' + Math.max(1, hoursTotal) + ' saat'
}

export function activatePlan(plan: 'bireysel' | 'kurumsal', licenseCode?: string): SubscriptionState {
  const current = ensureTrialStarted()
  const next: SubscriptionState = {
    ...current,
    status: plan,
    activatedAt: Date.now(),
    licenseCode: plan === 'kurumsal' ? licenseCode?.trim() || current.licenseCode : current.licenseCode,
  }
  write(next)
  return next
}

/** Test / preview helpers. */
export function simulateTrial(): SubscriptionState {
  const next: SubscriptionState = { status: 'trial', trialStartedAt: Date.now() }
  write(next)
  return next
}

export function simulateExpired(): SubscriptionState {
  const next: SubscriptionState = { status: 'expired', trialStartedAt: Date.now() - TRIAL_MS - 1000 }
  write(next)
  return next
}

export function useSubscription(): SubscriptionState {
  const [state, setState] = useState<SubscriptionState>(() => ensureTrialStarted())
  const [, setTick] = useState(0)
  useEffect(() => {
    const sync = () => setState(ensureTrialStarted())
    window.addEventListener(SUBSCRIPTION_EVENT, sync)
    window.addEventListener('storage', sync)
    const timer = window.setInterval(() => setTick((t) => t + 1), 60000)
    return () => {
      window.removeEventListener(SUBSCRIPTION_EVENT, sync)
      window.removeEventListener('storage', sync)
      window.clearInterval(timer)
    }
  }, [])
  return state
}
