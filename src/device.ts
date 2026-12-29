export function isAppleMobile(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function isMobileClient(): boolean {
  if (typeof window === 'undefined') return false
  return isAppleMobile() || window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 820
}

export function cappedPixelRatio(): number {
  const ratio = window.devicePixelRatio || 1
  return Math.min(ratio, isMobileClient() ? 1.5 : 2)
}

export function yieldToUi(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0)
  })
}
