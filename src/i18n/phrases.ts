import type { TargetLang } from '../types'

const PHRASES: Record<string, Record<TargetLang, string>> = {
  Merhaba: { TR: 'Merhaba', EN: 'Hello' },
  Teşekkürler: { TR: 'Teşekkürler', EN: 'Thank you' },
  Evet: { TR: 'Evet', EN: 'Yes' },
  Hayır: { TR: 'Hayır', EN: 'No' },
  Yardım: { TR: 'Yardım', EN: 'Help' },
  Nasılsınız: { TR: 'Nasılsınız', EN: 'How are you' },
  Nasılsın: { TR: 'Nasılsın', EN: 'How are you' },
  Lütfen: { TR: 'Lütfen', EN: 'Please' },
  Günaydın: { TR: 'Günaydın', EN: 'Good morning' },
  'İyi günler': { TR: 'İyi günler', EN: 'Good day' },
  'İyi akşamlar': { TR: 'İyi akşamlar', EN: 'Good evening' },
  'Hoşça kal': { TR: 'Hoşça kal', EN: 'Goodbye' },
  'Güle güle': { TR: 'Güle güle', EN: 'Goodbye' },
  Tamam: { TR: 'Tamam', EN: 'Okay' },
  'Özür dilerim': { TR: 'Özür dilerim', EN: 'I am sorry' },
  'Anlamadım': { TR: 'Anlamadım', EN: 'I did not understand' },
  'Tekrar eder misiniz': { TR: 'Tekrar eder misiniz', EN: 'Could you repeat that' },
}

function normalize(text: string): string {
  return text.trim().replace(/\s+/g, ' ')
}

function lookup(phrase: string, target: TargetLang): string | undefined {
  const exact = PHRASES[phrase]
  if (exact) return exact[target]
  const match = Object.keys(PHRASES).find((key) => key.toLocaleLowerCase('tr-TR') === phrase.toLocaleLowerCase('tr-TR'))
  return match ? PHRASES[match][target] : undefined
}

export function translateText(text: string, target: TargetLang): string {
  const source = normalize(text)
  if (!source) return ''
  if (target === 'TR') return source

  const exact = lookup(source, target)
  if (exact) return exact

  const parts = source.split(' ')
  return parts.map((part) => lookup(part, target) ?? part).join(' ')
}
