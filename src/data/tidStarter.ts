export type StarterCategoryId =
  | 'selamlasma'
  | 'yanit'
  | 'acil'
  | 'aile'
  | 'zamir'
  | 'soru'
  | 'sifat'
  | 'fiil'
  | 'yer'

export type StarterCategory = {
  id: StarterCategoryId
  label: string
  words: readonly string[]
}

export const STARTER_CATEGORIES: readonly StarterCategory[] = [
  {
    id: 'selamlasma',
    label: 'Selamlaşma',
    words: ['Merhaba', 'Teşekkürler', 'Hoşça kal', 'Özür dilemek', 'Rica etmek'],
  },
  {
    id: 'yanit',
    label: 'Yanıt',
    words: ['Evet', 'Hayır', 'Tamam', 'Olur', 'Olmaz'],
  },
  {
    id: 'acil',
    label: 'Acil / Sağlık',
    words: [
      'Yardım',
      'Tehlike',
      'Kaza',
      'Polis',
      'Doktor',
      'Hastane',
      'Hasta',
      'İlaç',
      'Eczane',
      'Geçmiş olsun',
    ],
  },
  {
    id: 'aile',
    label: 'Aile / Kişiler',
    words: ['Anne', 'Baba', 'Aile', 'Kardeş', 'Çocuk', 'Arkadaş'],
  },
  {
    id: 'zamir',
    label: 'Zamir',
    words: ['Ben', 'Sen', 'Biz'],
  },
  {
    id: 'soru',
    label: 'Soru',
    words: ['Kim', 'Nerede', 'Nasıl', 'Neden'],
  },
  {
    id: 'sifat',
    label: 'Sıfat / Durum',
    words: ['İyi', 'Kötü', 'Var', 'Yok', 'Üzgün', 'Yorgun', 'Yalnız'],
  },
  {
    id: 'fiil',
    label: 'Fiil',
    words: ['Beklemek', 'İçmek', 'Yemek', 'Bakmak', 'Görmek', 'Çalışmak'],
  },
  {
    id: 'yer',
    label: 'Yer / Nesne',
    words: ['Ev', 'Tuvalet', 'Telefon', 'Su'],
  },
]

export const STARTER_LABELS: readonly string[] = STARTER_CATEGORIES.flatMap((category) => [
  ...category.words,
])

/** Demo poses and the first-run synthetic set stay on the original five signs. */
export const DEMO_LABELS = ['Merhaba', 'Teşekkürler', 'Evet', 'Hayır', 'Yardım'] as const

const STARTER_SET = new Set(STARTER_LABELS)

export function isStarterLabel(label: string): boolean {
  return STARTER_SET.has(label)
}

export function asciiKey(value: string): string {
  return value
    .toLocaleLowerCase('tr-TR')
    .replaceAll('ı', 'i')
    .replaceAll('İ', 'i')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '')
}

const STARTER_BY_KEY = new Map(STARTER_LABELS.map((label) => [asciiKey(label), label]))

const STARTER_ALIASES: Record<string, string> = {
  tesekkur: 'Teşekkürler',
  tesekkurederim: 'Teşekkürler',
  hoscakal: 'Hoşça kal',
  hoscakalin: 'Hoşça kal',
  ozur: 'Özür dilemek',
  ozurdilemek: 'Özür dilemek',
  rica: 'Rica etmek',
  ricaetmek: 'Rica etmek',
  gecmisolsun: 'Geçmiş olsun',
}

export function matchStarterLabel(value: string): string | null {
  const key = asciiKey(value)
  if (!key) return null
  return STARTER_BY_KEY.get(key) ?? STARTER_ALIASES[key] ?? null
}

export function mergeStarterLabels(existing: string[]): string[] {
  const seen = new Set<string>()
  const next: string[] = []
  for (const label of STARTER_LABELS) {
    next.push(label)
    seen.add(label)
  }
  for (const label of existing) {
    const trimmed = label.trim()
    if (!trimmed || seen.has(trimmed)) continue
    next.push(trimmed)
    seen.add(trimmed)
  }
  return next
}

export function customLabels(labels: string[]): string[] {
  return labels.filter((label) => !isStarterLabel(label))
}

export function starterProgress(counts: Record<string, number>): { sampled: number; total: number } {
  const sampled = STARTER_LABELS.filter((label) => (counts[label] ?? 0) > 0).length
  return { sampled, total: STARTER_LABELS.length }
}
