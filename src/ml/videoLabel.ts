import { asciiKey, matchStarterLabel } from '../data/tidStarter'

const WORD_MAP: Record<string, string> = {
  tesekkur: 'teşekkür',
  tesekkurler: 'teşekkürler',
  ederim: 'ederim',
  hayir: 'hayır',
  yardim: 'yardım',
  nasilsin: 'nasılsın',
  gunaydin: 'günaydın',
  hoscakal: 'hoşça kal',
  ozur: 'özür',
  lutfen: 'lütfen',
  acil: 'acil',
  gorusuruz: 'görüşürüz',
  gecmis: 'geçmiş',
  olsun: 'olsun',
  dilemek: 'dilemek',
  etmek: 'etmek',
}

function titleCaseTr(value: string): string {
  if (!value) return value
  return value.charAt(0).toLocaleUpperCase('tr-TR') + value.slice(1).toLocaleLowerCase('tr-TR')
}

export function labelFromFilename(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, '')
  const withoutTake = base
    .replace(/[_-]?\d+$/g, '')
    .replace(/\(\d+\)$/g, '')
    .trim()
  const starter = matchStarterLabel(withoutTake)
  if (starter) return starter

  const words = withoutTake
    .replace(/[_-]+/g, ' ')
    .split(/\s+/)
    .map((word) => word.trim())
    .filter(Boolean)
    .map((word) => WORD_MAP[asciiKey(word)] ?? word)

  if (words.length === 0) return 'Yeni İşaret'
  const joined = words.map(titleCaseTr).join(' ')
  return matchStarterLabel(joined) ?? joined
}

export function isVideoFile(file: File): boolean {
  const name = file.name.toLowerCase()
  return (
    file.type.startsWith('video/') ||
    name.endsWith('.mp4') ||
    name.endsWith('.webm') ||
    name.endsWith('.mov')
  )
}
