export type GlossKind = 'sign' | 'fingerspell' | 'marker'

export type GlossToken = {
  gloss: string
  kind: GlossKind
  source: string
  description: string
  letters?: string[]
}

export type GlossResult = {
  input: string
  language: 'tr' | 'en'
  tokens: GlossToken[]
}

const DESCRIPTIONS: Record<string, string> = {
  MERHABA: 'Açık el göğüs hizasından yana doğru sallanır.',
  TEŞEKKÜRLER: 'Düz el çeneden öne doğru iner.',
  EVET: 'Yumruk aşağı yukarı sallanır, baş hafifçe eğilir.',
  HAYIR: 'İşaret parmağı iki yana sallanır, baş iki yana döner.',
  YARDIM: 'Bir el diğerinin üzerinde yukarı kalkar.',
  LÜTFEN: 'Düz el göğüste daire çizer.',
  NASILSIN: 'İki el avuçları yukarı bakarak hafifçe açılır.',
  İYİYİM: 'Başparmak yukarı, kısa bir onay hareketi.',
  BEN: 'İşaret parmağı göğsü gösterir.',
  SEN: 'İşaret parmağı karşıyı gösterir.',
  SU: 'El ağıza doğru üç kez yaklaşır.',
  GÜNAYDIN: 'El yüz hizasından yukarı açılır.',
  HOŞÇAKAL: 'Açık el veda için sallanır.',
  ANLADIM: 'İşaret parmağı şakaktan öne çıkar.',
  ÖZÜR: 'Yumruk göğüste daire çizer.',
  BEKLE: 'Açık eller önde kısa süre durur.',
  TAMAM: 'Başparmak ve işaret parmağı halka yapar.',
  NEREDE: 'İşaret parmağı iki yana kısa soru hareketi yapar.',
  DOKTOR: 'İki parmak bilekte nabız noktasına dokunur.',
  ACİL: 'El göğüste hızlıca iki kez vurulur.',
  GİTMEK: 'El gövdeden dışarı doğru ilerler.',
  GELMEK: 'El dışarıdan gövdeye doğru gelir.',
  İSTEMEK: 'Açık el kendine doğru çekilir.',
  SEVMEK: 'İki el göğüste çaprazlanır.',
  DEĞİL: 'El yana doğru keskin biçimde çevrilir.',
  YOK: 'İki el aşağı doğru açılıp kapanır.',
  SORU: 'Kaşlar kalkar, baş hafifçe öne gelir.',
  BUGÜN: 'İki el aşağı doğru kısa bir vuruş yapar.',
  YARIN: 'Başparmak yanaktan öne doğru çıkar.',
  DÜN: 'Başparmak omza doğru geri gider.',
  ŞİMDİ: 'İki el aşağı doğru iner.',
}

const WORD_GLOSS: Record<string, string> = {
  merhaba: 'MERHABA',
  selam: 'MERHABA',
  teşekkürler: 'TEŞEKKÜRLER',
  teşekkür: 'TEŞEKKÜRLER',
  sağol: 'TEŞEKKÜRLER',
  sağolun: 'TEŞEKKÜRLER',
  evet: 'EVET',
  hayır: 'HAYIR',
  yardım: 'YARDIM',
  lütfen: 'LÜTFEN',
  nasılsın: 'NASILSIN',
  nasılsınız: 'NASILSIN',
  nasıl: 'NASILSIN',
  how: 'NASILSIN',
  iyiyim: 'İYİYİM',
  iyiyiz: 'İYİYİM',
  iyi: 'İYİYİM',
  ben: 'BEN',
  sen: 'SEN',
  siz: 'SEN',
  su: 'SU',
  günaydın: 'GÜNAYDIN',
  hoşçakal: 'HOŞÇAKAL',
  'hoşça': 'HOŞÇAKAL',
  güle: 'HOŞÇAKAL',
  anladım: 'ANLADIM',
  anlamak: 'ANLADIM',
  özür: 'ÖZÜR',
  pardon: 'ÖZÜR',
  bekle: 'BEKLE',
  bekleyin: 'BEKLE',
  tamam: 'TAMAM',
  nerede: 'NEREDE',
  doktor: 'DOKTOR',
  acil: 'ACİL',
  gitmek: 'GİTMEK',
  git: 'GİTMEK',
  gidiyorum: 'GİTMEK',
  gelmek: 'GELMEK',
  gel: 'GELMEK',
  geliyorum: 'GELMEK',
  istemek: 'İSTEMEK',
  istiyorum: 'İSTEMEK',
  istiyor: 'İSTEMEK',
  istiyoruz: 'İSTEMEK',
  lazım: 'İSTEMEK',
  gerek: 'İSTEMEK',
  sevmek: 'SEVMEK',
  seviyorum: 'SEVMEK',
  değil: 'DEĞİL',
  değilim: 'DEĞİL',
  değilsin: 'DEĞİL',
  değiliz: 'DEĞİL',
  değildir: 'DEĞİL',
  yok: 'YOK',
  bugün: 'BUGÜN',
  yarın: 'YARIN',
  dün: 'DÜN',
  şimdi: 'ŞİMDİ',
  hello: 'MERHABA',
  hi: 'MERHABA',
  thanks: 'TEŞEKKÜRLER',
  thank: 'TEŞEKKÜRLER',
  yes: 'EVET',
  no: 'HAYIR',
  help: 'YARDIM',
  please: 'LÜTFEN',
  fine: 'İYİYİM',
  good: 'İYİYİM',
  i: 'BEN',
  me: 'BEN',
  you: 'SEN',
  water: 'SU',
  morning: 'GÜNAYDIN',
  goodbye: 'HOŞÇAKAL',
  bye: 'HOŞÇAKAL',
  understand: 'ANLADIM',
  understood: 'ANLADIM',
  sorry: 'ÖZÜR',
  wait: 'BEKLE',
  okay: 'TAMAM',
  ok: 'TAMAM',
  where: 'NEREDE',
  doctor: 'DOKTOR',
  emergency: 'ACİL',
  urgent: 'ACİL',
  go: 'GİTMEK',
  come: 'GELMEK',
  want: 'İSTEMEK',
  need: 'İSTEMEK',
  love: 'SEVMEK',
  not: 'DEĞİL',
  today: 'BUGÜN',
  tomorrow: 'YARIN',
  yesterday: 'DÜN',
  now: 'ŞİMDİ',
}

const PHRASES: Array<{ pattern: RegExp; glosses: string[] }> = [
  { pattern: /^(merhaba|selam),?\s+nasılsın(ız)?\??$/, glosses: ['MERHABA', 'NASILSIN'] },
  { pattern: /^yardım eder misin(iz)?\??$/, glosses: ['YARDIM', 'İSTEMEK'] },
  { pattern: /^teşekkürler,?\s+iyiyim\.?$/, glosses: ['TEŞEKKÜRLER', 'İYİYİM'] },
  { pattern: /^evet,?\s+anladım\.?$/, glosses: ['EVET', 'ANLADIM'] },
  { pattern: /^acil doktor lazım\.?$/, glosses: ['ACİL', 'DOKTOR', 'İSTEMEK'] },
  { pattern: /^(hello|hi),?\s+how are you\??$/, glosses: ['MERHABA', 'NASILSIN'] },
  { pattern: /^can you help( me)?\??$/, glosses: ['YARDIM', 'İSTEMEK'] },
  { pattern: /^thank you,?\s+(i am|im) fine\.?$/, glosses: ['TEŞEKKÜRLER', 'İYİYİM'] },
  { pattern: /^yes,?\s+(i )?understand\.?$/, glosses: ['EVET', 'ANLADIM'] },
  { pattern: /^(i need a doctor|emergency doctor)\.?$/, glosses: ['ACİL', 'DOKTOR', 'İSTEMEK'] },
]

const STOPWORDS = new Set([
  'bir',
  've',
  'ile',
  'de',
  'da',
  'ki',
  'bu',
  'şu',
  'o',
  'mi',
  'mı',
  'mu',
  'mü',
  'misin',
  'mısın',
  'musun',
  'müsün',
  'misiniz',
  'eder',
  'the',
  'a',
  'an',
  'to',
  'is',
  'are',
  'am',
  'do',
  'does',
  'did',
  'can',
  'me',
])

const TIME_GLOSSES = new Set(['BUGÜN', 'YARIN', 'DÜN', 'ŞİMDİ'])
const QUESTION_WORDS = new Set(['nasıl', 'nasılsın', 'nasılsınız', 'nerede', 'kim', 'ne', 'how', 'where', 'who', 'what'])
const NEGATION = new Set(['değil', 'yok', 'not', 'no'])

export function normalizeTidText(text: string): string {
  return text
    .trim()
    .replace(/[’']/g, '')
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('tr-TR')
}

function stripPunctuation(text: string): string {
  return text.replace(/[.,!;:]+/g, ' ').replace(/\s+/g, ' ').trim()
}

function detectLanguage(text: string): 'tr' | 'en' {
  if (/[çğıöşü]/i.test(text)) return 'tr'
  const words = stripPunctuation(normalizeTidText(text)).split(' ').filter(Boolean)
  const englishHits = words.filter((word) =>
    ['hello', 'hi', 'thank', 'thanks', 'you', 'please', 'help', 'how', 'are', 'doctor', 'emergency', 'yes'].includes(word),
  ).length
  const turkishHits = words.filter((word) => WORD_GLOSS[word] && !['hello', 'hi', 'thanks', 'thank', 'yes', 'help'].includes(word)).length
  return englishHits > turkishHits ? 'en' : 'tr'
}

function fingerspell(word: string): GlossToken {
  const letters = [...word.toLocaleUpperCase('tr-TR')].filter((letter) => /[A-ZÇĞİÖŞÜ]/i.test(letter))
  return {
    gloss: letters.join('-') || word.toLocaleUpperCase('tr-TR'),
    kind: 'fingerspell',
    source: word,
    description: `Bilinmeyen sözcük parmak alfabesiyle harf harf gösterilir: ${letters.join(' ')}`,
    letters,
  }
}

function signToken(gloss: string, source: string): GlossToken {
  return {
    gloss,
    kind: gloss === 'SORU' ? 'marker' : 'sign',
    source,
    description: DESCRIPTIONS[gloss] ?? `${gloss} işareti oynatılır.`,
  }
}

function simplifyWord(word: string): string {
  return word
    .replace(/(yorum|iyorum|ıyor|iyor|uyor|üyor)$/u, '')
    .replace(/(ler|lar)$/u, '')
    .replace(/(sin|sın|sun|sün|siniz)$/u, '')
}

export function glossSentence(input: string): GlossResult {
  const language = detectLanguage(input)
  const normalized = normalizeTidText(input)
  const question = /\?/.test(input) || /\b(mi|mı|mu|mü|misin|mısın|musun|müsün)\b/u.test(normalized)
  const bare = stripPunctuation(normalized).replace(/\?/g, '').trim()

  const phrase = PHRASES.find((item) => item.pattern.test(bare) || item.pattern.test(`${bare}?`))
  const rawTokens: GlossToken[] = []

  if (phrase) {
    for (const gloss of phrase.glosses) rawTokens.push(signToken(gloss, gloss.toLocaleLowerCase('tr-TR')))
  } else {
    const words = bare.split(' ').filter(Boolean)
    for (const word of words) {
      if (STOPWORDS.has(word)) continue
      const direct = WORD_GLOSS[word] ?? WORD_GLOSS[simplifyWord(word)]
      if (direct) rawTokens.push(signToken(direct, word))
      else rawTokens.push(fingerspell(word))
    }
  }

  const time = rawTokens.filter((token) => TIME_GLOSSES.has(token.gloss))
  const negation = rawTokens.filter((token) => token.gloss === 'DEĞİL' || token.gloss === 'YOK')
  const rest = rawTokens.filter(
    (token) => !TIME_GLOSSES.has(token.gloss) && token.gloss !== 'DEĞİL' && token.gloss !== 'YOK' && token.gloss !== 'SORU',
  )

  const asked =
    question ||
    rest.some((token) => QUESTION_WORDS.has(token.source) || token.gloss === 'NASILSIN' || token.gloss === 'NEREDE') ||
    /\b(how|where|who|what)\b/.test(bare)

  if (NEGATION.has('değil') && /\b(değil|not)\b/.test(bare) && !negation.some((token) => token.gloss === 'DEĞİL')) {
    negation.push(signToken('DEĞİL', 'değil'))
  }

  const tokens = [...time, ...rest, ...negation]
  if (asked) tokens.push(signToken('SORU', '?'))

  return { input, language, tokens }
}

export function glossLabel(gloss: string): string {
  if (!gloss) return ''
  return gloss.charAt(0) + gloss.slice(1).toLocaleLowerCase('tr-TR')
}
