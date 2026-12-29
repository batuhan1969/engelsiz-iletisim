import { STORAGE_KEYS } from '../constants'

export type RegisterMethod = 'apple' | 'google' | 'phone' | 'email'

export type LocalProfile = {
  method: RegisterMethod
  fullName: string
  phone: string
  email: string
  tcKimlik: string
  disabilityCard: string
  emergencyName: string
  emergencyPhone: string
  kvkkAccepted: boolean
  createdAt: string
  updatedAt: string
}

export const REGISTER_METHODS: Array<{ id: RegisterMethod; label: string }> = [
  { id: 'apple', label: 'Apple ile Devam Et' },
  { id: 'google', label: 'Google ile Devam Et' },
  { id: 'phone', label: 'Telefon ile Kayıt' },
  { id: 'email', label: 'E-posta ile Kayıt' },
]

export function methodLabel(method: RegisterMethod): string {
  return REGISTER_METHODS.find((item) => item.id === method)?.label ?? method
}

/** Short badge shown in Settings for how the user signed in. */
export function signInBadge(method: RegisterMethod): string {
  if (method === 'google') return 'Google ile giriş'
  if (method === 'apple') return 'Apple ile giriş'
  return 'Kişisel profil'
}

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '')
}

export function isValidTcKimlik(value: string): boolean {
  return /^[1-9]\d{10}$/.test(digitsOnly(value))
}

export function isValidPhone(value: string): boolean {
  const digits = digitsOnly(value)
  return digits.length >= 10 && digits.length <= 13
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

export function maskSecret(value: string): string {
  const raw = value.trim()
  if (!raw) return '—'
  if (raw.length <= 4) return '*'.repeat(raw.length)
  return `${raw.slice(0, 2)}${'*'.repeat(raw.length - 4)}${raw.slice(-2)}`
}

function isProfile(value: unknown): value is LocalProfile {
  if (!value || typeof value !== 'object') return false
  const entry = value as Record<string, unknown>
  return (
    (entry.method === 'apple' ||
      entry.method === 'google' ||
      entry.method === 'phone' ||
      entry.method === 'email') &&
    typeof entry.fullName === 'string' &&
    typeof entry.phone === 'string' &&
    typeof entry.tcKimlik === 'string' &&
    entry.kvkkAccepted === true
  )
}

export function loadProfile(): LocalProfile | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.profile)
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    if (!isProfile(parsed)) return null
    return {
      method: parsed.method,
      fullName: parsed.fullName,
      phone: parsed.phone,
      email: typeof parsed.email === 'string' ? parsed.email : '',
      tcKimlik: parsed.tcKimlik,
      disabilityCard: typeof parsed.disabilityCard === 'string' ? parsed.disabilityCard : '',
      emergencyName: typeof parsed.emergencyName === 'string' ? parsed.emergencyName : '',
      emergencyPhone: typeof parsed.emergencyPhone === 'string' ? parsed.emergencyPhone : '',
      kvkkAccepted: true,
      createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    }
  } catch {
    return null
  }
}

export const PROFILE_CHANGED_EVENT = 'engelsiz-profile-changed'

function notifyProfileChanged(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(PROFILE_CHANGED_EVENT))
}

export function saveProfile(profile: LocalProfile): void {
  localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile))
  notifyProfileChanged()
}

export function clearProfile(): void {
  try {
    localStorage.removeItem('engelsiz.account.v1')
  } catch {
    // ignore
  }
  localStorage.removeItem(STORAGE_KEYS.profile)
  notifyProfileChanged()
}
