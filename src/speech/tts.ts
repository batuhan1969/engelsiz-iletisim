import { TARGET_LANGS } from '../constants'
import type { TargetLang } from '../types'

export function speechLang(target: TargetLang): string {
  return TARGET_LANGS.find((item) => item.id === target)?.speech ?? 'tr-TR'
}

export function listVoicesFor(target: TargetLang): SpeechSynthesisVoice[] {
  if (typeof speechSynthesis === 'undefined') return []
  const prefix = speechLang(target).slice(0, 2).toLowerCase()
  return speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith(prefix))
}

export function speakText(text: string, target: TargetLang = 'TR'): boolean {
  if (!text.trim() || typeof speechSynthesis === 'undefined') return false
  speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = speechLang(target)
  const voice = listVoicesFor(target)[0]
  if (voice) utterance.voice = voice
  utterance.rate = 0.96
  speechSynthesis.speak(utterance)
  return true
}

export function speakTurkish(text: string): boolean {
  return speakText(text, 'TR')
}

export function stopSpeaking(): void {
  if (typeof speechSynthesis === 'undefined') return
  speechSynthesis.cancel()
}

export function isSpeaking(): boolean {
  return typeof speechSynthesis !== 'undefined' && speechSynthesis.speaking
}
