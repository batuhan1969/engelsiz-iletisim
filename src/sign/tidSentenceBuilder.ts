export type BuiltSentence = {
  tokens: string[]
  turkish: string
  english: string
}

type Phrase = { tr: string; en: string }

const SUBJECTS = new Set(['BEN', 'SEN', 'BİZ'])
const QUESTIONS = new Set(['KİM', 'NEREDE', 'NASIL', 'NEDEN'])
const NEGATIONS = new Set(['HAYIR', 'YOK', 'OLMAZ'])
const PLACES = new Set(['HASTANE', 'ECZANE', 'TUVALET', 'POLİS', 'EV', 'DOKTOR'])
const PEOPLE = new Set(['ANNE', 'BABA', 'AİLE', 'KARDEŞ', 'ÇOCUK', 'ARKADAŞ', 'DOKTOR', 'POLİS'])
const STATES = new Set(['HASTA', 'İYİ', 'KÖTÜ', 'ÜZGÜN', 'YORGUN', 'YALNIZ'])
const VERBS = new Set(['BEKLEMEK', 'İÇMEK', 'YEMEK', 'BAKMAK', 'GÖRMEK', 'ÇALIŞMAK'])

const DISPLAY: Record<string, string> = {
  MERHABA: 'Merhaba',
  TEŞEKKÜRLER: 'Teşekkürler',
  'HOŞÇA KAL': 'Hoşça kal',
  'ÖZÜR DİLEMEK': 'Özür dilemek',
  'RİCA ETMEK': 'Rica etmek',
  EVET: 'Evet',
  HAYIR: 'Hayır',
  TAMAM: 'Tamam',
  OLUR: 'Olur',
  OLMAZ: 'Olmaz',
  YARDIM: 'Yardım',
  TEHLİKE: 'Tehlike',
  KAZA: 'Kaza',
  POLİS: 'Polis',
  DOKTOR: 'Doktor',
  HASTANE: 'Hastane',
  HASTA: 'Hasta',
  İLAÇ: 'İlaç',
  ECZANE: 'Eczane',
  'GEÇMİŞ OLSUN': 'Geçmiş olsun',
  ANNE: 'Anne',
  BABA: 'Baba',
  AİLE: 'Aile',
  KARDEŞ: 'Kardeş',
  ÇOCUK: 'Çocuk',
  ARKADAŞ: 'Arkadaş',
  BEN: 'Ben',
  SEN: 'Sen',
  BİZ: 'Biz',
  KİM: 'Kim',
  NEREDE: 'Nerede',
  NASIL: 'Nasıl',
  NEDEN: 'Neden',
  İYİ: 'İyi',
  KÖTÜ: 'Kötü',
  VAR: 'Var',
  YOK: 'Yok',
  ÜZGÜN: 'Üzgün',
  YORGUN: 'Yorgun',
  YALNIZ: 'Yalnız',
  BEKLEMEK: 'Beklemek',
  İÇMEK: 'İçmek',
  YEMEK: 'Yemek',
  BAKMAK: 'Bakmak',
  GÖRMEK: 'Görmek',
  ÇALIŞMAK: 'Çalışmak',
  EV: 'Ev',
  TUVALET: 'Tuvalet',
  TELEFON: 'Telefon',
  SU: 'Su',
}

const STATE_TR: Record<string, Record<string, string>> = {
  BEN: { HASTA: 'hastayım', İYİ: 'iyiyim', KÖTÜ: 'kötüyüm', ÜZGÜN: 'üzgünüm', YORGUN: 'yorgunum', YALNIZ: 'yalnızım' },
  SEN: { HASTA: 'hastasın', İYİ: 'iyisin', KÖTÜ: 'kötüsün', ÜZGÜN: 'üzgünsün', YORGUN: 'yorgunsun', YALNIZ: 'yalnızsın' },
  BİZ: { HASTA: 'hastayız', İYİ: 'iyiyiz', KÖTÜ: 'kötüyüz', ÜZGÜN: 'üzgünüz', YORGUN: 'yorgunuz', YALNIZ: 'yalnızız' },
}

const STATE_EN: Record<string, Record<string, string>> = {
  BEN: { HASTA: 'I am sick', İYİ: 'I am fine', KÖTÜ: 'I feel bad', ÜZGÜN: 'I am sad', YORGUN: 'I am tired', YALNIZ: 'I am alone' },
  SEN: { HASTA: 'You are sick', İYİ: 'You are fine', KÖTÜ: 'You feel bad', ÜZGÜN: 'You are sad', YORGUN: 'You are tired', YALNIZ: 'You are alone' },
  BİZ: { HASTA: 'We are sick', İYİ: 'We are fine', KÖTÜ: 'We feel bad', ÜZGÜN: 'We are sad', YORGUN: 'We are tired', YALNIZ: 'We are alone' },
}

const WANT_TR: Record<string, Record<string, string>> = {
  BEN: { İÇMEK: 'içmek istiyorum', YEMEK: 'yemek istiyorum', BEKLEMEK: 'bekliyorum', BAKMAK: 'bakıyorum', GÖRMEK: 'görmek istiyorum', ÇALIŞMAK: 'çalışıyorum' },
  SEN: { İÇMEK: 'içmek istiyorsun', YEMEK: 'yemek istiyorsun', BEKLEMEK: 'bekliyorsun', BAKMAK: 'bakıyorsun', GÖRMEK: 'görmek istiyorsun', ÇALIŞMAK: 'çalışıyorsun' },
  BİZ: { İÇMEK: 'içmek istiyoruz', YEMEK: 'yemek istiyoruz', BEKLEMEK: 'bekliyoruz', BAKMAK: 'bakıyoruz', GÖRMEK: 'görmek istiyoruz', ÇALIŞMAK: 'çalışıyoruz' },
}

const WANT_EN: Record<string, Record<string, string>> = {
  BEN: { İÇMEK: 'I want to drink', YEMEK: 'I want to eat', BEKLEMEK: 'I am waiting', BAKMAK: 'I am looking', GÖRMEK: 'I want to see', ÇALIŞMAK: 'I am working' },
  SEN: { İÇMEK: 'You want to drink', YEMEK: 'You want to eat', BEKLEMEK: 'You are waiting', BAKMAK: 'You are looking', GÖRMEK: 'You want to see', ÇALIŞMAK: 'You are working' },
  BİZ: { İÇMEK: 'We want to drink', YEMEK: 'We want to eat', BEKLEMEK: 'We are waiting', BAKMAK: 'We are looking', GÖRMEK: 'We want to see', ÇALIŞMAK: 'We are working' },
}

const PLACE_EN: Record<string, string> = {
  HASTANE: 'hospital',
  ECZANE: 'pharmacy',
  TUVALET: 'restroom',
  POLİS: 'police',
  EV: 'home',
  DOKTOR: 'doctor',
  İLAÇ: 'medicine',
  SU: 'water',
  TELEFON: 'phone',
  YEMEK: 'food',
  ANNE: 'mother',
  BABA: 'father',
  AİLE: 'family',
  KARDEŞ: 'sibling',
  ÇOCUK: 'child',
  ARKADAŞ: 'friend',
}

const WORD_EN: Record<string, string> = {
  MERHABA: 'hello',
  TEŞEKKÜRLER: 'thank you',
  'HOŞÇA KAL': 'goodbye',
  'ÖZÜR DİLEMEK': 'sorry',
  'RİCA ETMEK': 'you are welcome',
  EVET: 'yes',
  HAYIR: 'no',
  TAMAM: 'okay',
  OLUR: 'that works',
  OLMAZ: 'that will not work',
  YARDIM: 'help',
  TEHLİKE: 'danger',
  KAZA: 'accident',
  POLİS: 'police',
  DOKTOR: 'doctor',
  HASTANE: 'hospital',
  HASTA: 'sick',
  İLAÇ: 'medicine',
  ECZANE: 'pharmacy',
  'GEÇMİŞ OLSUN': 'get well soon',
  ANNE: 'mother',
  BABA: 'father',
  AİLE: 'family',
  KARDEŞ: 'sibling',
  ÇOCUK: 'child',
  ARKADAŞ: 'friend',
  BEN: 'I',
  SEN: 'you',
  BİZ: 'we',
  KİM: 'who',
  NEREDE: 'where',
  NASIL: 'how',
  NEDEN: 'why',
  İYİ: 'fine',
  KÖTÜ: 'bad',
  VAR: 'there is',
  YOK: 'there is not',
  ÜZGÜN: 'sad',
  YORGUN: 'tired',
  YALNIZ: 'alone',
  BEKLEMEK: 'wait',
  İÇMEK: 'drink',
  YEMEK: 'eat',
  BAKMAK: 'look',
  GÖRMEK: 'see',
  ÇALIŞMAK: 'work',
  EV: 'home',
  TUVALET: 'restroom',
  TELEFON: 'phone',
  SU: 'water',
}

function englishWord(token: string): string {
  return WORD_EN[token] ?? PLACE_EN[token] ?? (DISPLAY[token] ?? token).toLocaleLowerCase('en-US')
}

const STATE_STEM: Record<string, string> = {
  HASTA: 'hasta',
  İYİ: 'iyi',
  KÖTÜ: 'kötü',
  ÜZGÜN: 'üzgün',
  YORGUN: 'yorgun',
  YALNIZ: 'yalnız',
}

const NEGATIVE_COPULA: Record<string, string> = {
  BEN: 'değilim',
  SEN: 'değilsin',
  BİZ: 'değiliz',
}

const WHY_STATE_EN: Record<string, Record<string, string>> = {
  BEN: { HASTA: 'Why am I sick?', İYİ: 'Why am I fine?', KÖTÜ: 'Why do I feel bad?', ÜZGÜN: 'Why am I sad?', YORGUN: 'Why am I tired?', YALNIZ: 'Why am I alone?' },
  SEN: { HASTA: 'Why are you sick?', İYİ: 'Why are you fine?', KÖTÜ: 'Why do you feel bad?', ÜZGÜN: 'Why are you sad?', YORGUN: 'Why are you tired?', YALNIZ: 'Why are you alone?' },
  BİZ: { HASTA: 'Why are we sick?', İYİ: 'Why are we fine?', KÖTÜ: 'Why do we feel bad?', ÜZGÜN: 'Why are we sad?', YORGUN: 'Why are we tired?', YALNIZ: 'Why are we alone?' },
}

const EXACT: Record<string, Phrase> = {
  MERHABA: { tr: 'Merhaba.', en: 'Hello.' },
  TEŞEKKÜRLER: { tr: 'Teşekkür ederim.', en: 'Thank you.' },
  'HOŞÇA KAL': { tr: 'Hoşça kal.', en: 'Goodbye.' },
  'ÖZÜR DİLEMEK': { tr: 'Özür dilerim.', en: 'I am sorry.' },
  'RİCA ETMEK': { tr: 'Rica ederim.', en: 'You are welcome.' },
  EVET: { tr: 'Evet.', en: 'Yes.' },
  HAYIR: { tr: 'Hayır.', en: 'No.' },
  TAMAM: { tr: 'Tamam.', en: 'Okay.' },
  OLUR: { tr: 'Olur.', en: 'That works.' },
  OLMAZ: { tr: 'Olmaz.', en: 'That will not work.' },
  'GEÇMİŞ OLSUN': { tr: 'Geçmiş olsun.', en: 'Get well soon.' },
  YARDIM: { tr: 'Yardıma ihtiyacım var.', en: 'I need help.' },
  TEHLİKE: { tr: 'Tehlike var!', en: 'There is danger!' },
  KAZA: { tr: 'Kaza var!', en: 'There has been an accident!' },
  HASTA: { tr: 'Hastayım.', en: 'I am sick.' },
  İLAÇ: { tr: 'İlaç lazım.', en: 'I need medicine.' },
  SU: { tr: 'Su istiyorum.', en: 'I want water.' },
  DOKTOR: { tr: 'Doktora ihtiyacım var.', en: 'I need a doctor.' },
  HASTANE: { tr: 'Hastaneye gitmem gerekiyor.', en: 'I need to go to the hospital.' },
  ECZANE: { tr: 'Eczaneye gitmem gerekiyor.', en: 'I need to go to the pharmacy.' },
  POLİS: { tr: 'Polis çağırın.', en: 'Please call the police.' },
  'MERHABA NASIL SEN': { tr: 'Merhaba, nasılsın?', en: 'Hello, how are you?' },
  'MERHABA NASIL': { tr: 'Merhaba, nasılsın?', en: 'Hello, how are you?' },
  'NASIL SEN': { tr: 'Nasılsın?', en: 'How are you?' },
  'SEN NASIL': { tr: 'Nasılsın?', en: 'How are you?' },
  'BEN HASTA': { tr: 'Ben hastayım.', en: 'I am sick.' },
  'BEN HASTA YARDIM': { tr: 'Ben hastayım, yardıma ihtiyacım var.', en: 'I am sick and I need help.' },
  'BEN SU İÇMEK': { tr: 'Su içmek istiyorum.', en: 'I want to drink water.' },
  'SU İÇMEK': { tr: 'Su içmek istiyorum.', en: 'I want to drink water.' },
  'BEN YEMEK': { tr: 'Yemek istiyorum.', en: 'I want to eat.' },
  YEMEK: { tr: 'Yemek istiyorum.', en: 'I want to eat.' },
  'BEN SU': { tr: 'Su istiyorum.', en: 'I want water.' },
  'POLİS YARDIM': { tr: 'Acil polis ve yardım gerekiyor!', en: 'Emergency police and help are needed!' },
  'POLİS KAZA': { tr: 'Acil polis gerekiyor, kaza var!', en: 'Emergency police are needed, there has been an accident!' },
  'POLİS TEHLİKE': { tr: 'Acil polis gerekiyor, tehlike var!', en: 'Emergency police are needed, there is danger!' },
  'KAZA YARDIM': { tr: 'Kaza var, yardıma ihtiyacım var!', en: 'There has been an accident and I need help!' },
  'TEHLİKE YARDIM': { tr: 'Tehlike var, yardıma ihtiyacım var!', en: 'There is danger and I need help!' },
  'YARDIM POLİS': { tr: 'Acil polis ve yardım gerekiyor!', en: 'Emergency police and help are needed!' },
  'NEREDE HASTANE': { tr: 'Hastane nerede?', en: 'Where is the hospital?' },
  'HASTANE NEREDE': { tr: 'Hastane nerede?', en: 'Where is the hospital?' },
  'NEREDE ECZANE': { tr: 'Eczane nerede?', en: 'Where is the pharmacy?' },
  'ECZANE NEREDE': { tr: 'Eczane nerede?', en: 'Where is the pharmacy?' },
  'NEREDE TUVALET': { tr: 'Tuvalet nerede?', en: 'Where is the restroom?' },
  'TUVALET NEREDE': { tr: 'Tuvalet nerede?', en: 'Where is the restroom?' },
  'NEREDE POLİS': { tr: 'Polis nerede?', en: 'Where are the police?' },
  'POLİS NEREDE': { tr: 'Polis nerede?', en: 'Where are the police?' },
  'NEREDE EV': { tr: 'Ev nerede?', en: 'Where is home?' },
  'EV NEREDE': { tr: 'Ev nerede?', en: 'Where is home?' },
  'NEREDE DOKTOR': { tr: 'Doktor nerede?', en: 'Where is the doctor?' },
  'DOKTOR NEREDE': { tr: 'Doktor nerede?', en: 'Where is the doctor?' },
  'BEN İYİ': { tr: 'Ben iyiyim.', en: 'I am fine.' },
  'SEN İYİ': { tr: 'Sen iyisin.', en: 'You are fine.' },
}

export function canonicalSign(label: string): string {
  return label.trim().replace(/\s+/g, ' ').toLocaleUpperCase('tr-TR')
}

export function displaySign(label: string): string {
  const key = canonicalSign(label)
  return DISPLAY[key] ?? label.trim()
}

function capitalize(text: string): string {
  if (!text) return text
  return text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1)
}

function finish(text: string, mark: '.' | '?' | '!'): string {
  const trimmed = text.trim().replace(/[.?!]+$/g, '')
  if (!trimmed) return ''
  return `${capitalize(trimmed)}${mark}`
}

function subjectOf(tokens: string[]): string {
  return tokens.find((token) => SUBJECTS.has(token)) ?? 'BEN'
}

function fallback(tokens: string[]): Phrase {
  const question = tokens.find((token) => QUESTIONS.has(token))
  const negated = tokens.some((token) => NEGATIONS.has(token))
  const subject = subjectOf(tokens)
  const subjectLabel = DISPLAY[subject] ?? 'Ben'
  const state = tokens.find((token) => STATES.has(token))
  const verb = tokens.find((token) => VERBS.has(token))
  const place = tokens.find((token) => PLACES.has(token))
  const person = tokens.find((token) => PEOPLE.has(token) && token !== place)
  const object = tokens.find((token) => token === 'SU' || token === 'İLAÇ' || token === 'TELEFON' || token === 'YEMEK')
  const wantsHelp = tokens.includes('YARDIM')
  const emergency = tokens.some((token) => token === 'KAZA' || token === 'TEHLİKE' || token === 'POLİS')

  if (question === 'NEREDE') {
    const topic = place ?? person ?? object
    if (topic) {
      const name = DISPLAY[topic]
      const english = englishWord(topic)
      return {
        tr: `${name} nerede?`,
        en: topic === 'POLİS' ? 'Where are the police?' : `Where is the ${english}?`,
      }
    }
  }
  if (question === 'NASIL' && (tokens.includes('SEN') || tokens.includes('MERHABA'))) {
    return { tr: tokens.includes('MERHABA') ? 'Merhaba, nasılsın?' : 'Nasılsın?', en: tokens.includes('MERHABA') ? 'Hello, how are you?' : 'How are you?' }
  }
  if (question === 'KİM') {
    const topic = person ?? state ?? place
    if (topic) {
      const english = englishWord(topic)
      const article = PEOPLE.has(topic) || PLACES.has(topic) ? `the ${english}` : english
      return { tr: `${DISPLAY[topic]} kim?`, en: `Who is ${article}?` }
    }
    return { tr: 'Kim?', en: 'Who?' }
  }
  if (question === 'NEDEN') {
    const topic = state ?? verb ?? place
    if (topic && STATES.has(topic)) {
      const subject = tokens.some((token) => SUBJECTS.has(token)) ? subjectOf(tokens) : 'BEN'
      return { tr: `Neden ${STATE_TR[subject][topic]}?`, en: WHY_STATE_EN[subject][topic] }
    }
    if (topic) return { tr: `Neden ${DISPLAY[topic].toLocaleLowerCase('tr-TR')}?`, en: `Why ${englishWord(topic)}?` }
    return { tr: 'Neden?', en: 'Why?' }
  }
  if (question === 'NASIL') {
    const topic = state ?? verb ?? place
    if (topic) return { tr: `${DISPLAY[topic]} nasıl?`, en: `How is ${englishWord(topic)}?` }
    return { tr: 'Nasıl?', en: 'How?' }
  }

  if (emergency && (wantsHelp || tokens.includes('KAZA') || tokens.includes('TEHLİKE'))) {
    const bitsTr = [
      tokens.includes('KAZA') ? 'kaza var' : '',
      tokens.includes('TEHLİKE') ? 'tehlike var' : '',
      tokens.includes('POLİS') || wantsHelp ? 'acil polis ve yardım gerekiyor' : '',
    ].filter(Boolean)
    const bitsEn = [
      tokens.includes('KAZA') ? 'there has been an accident' : '',
      tokens.includes('TEHLİKE') ? 'there is danger' : '',
      tokens.includes('POLİS') || wantsHelp ? 'emergency police and help are needed' : '',
    ].filter(Boolean)
    return { tr: finish(bitsTr.join(', '), '!'), en: finish(bitsEn.join(', '), '!') }
  }

  if (state && STATE_TR[subject]?.[state]) {
    let tr = `${subjectLabel} ${STATE_TR[subject][state]}`
    let en = STATE_EN[subject][state]
    if (wantsHelp) {
      tr += ', yardıma ihtiyacım var'
      en += ' and I need help'
    }
    if (negated) {
      tr = `${subjectLabel} ${STATE_STEM[state]} ${NEGATIVE_COPULA[subject]}`
      en = en.replace(' am ', ' am not ').replace(' are ', ' are not ')
    }
    return { tr: finish(tr, negated ? '.' : '.'), en: finish(en, '.') }
  }

  if (verb && WANT_TR[subject]?.[verb]) {
    const drink = verb === 'İÇMEK' && object === 'SU'
    const tr = drink ? `${subjectLabel === 'Ben' ? '' : `${subjectLabel} `}su içmek istiyorum`.replace('istiyorum', subject === 'SEN' ? 'istiyorsun' : subject === 'BİZ' ? 'istiyoruz' : 'istiyorum') : `${subjectLabel} ${WANT_TR[subject][verb]}`
    const en = drink
      ? subject === 'SEN'
        ? 'You want to drink water'
        : subject === 'BİZ'
          ? 'We want to drink water'
          : 'I want to drink water'
      : WANT_EN[subject][verb]
    if (negated) {
      return {
        tr: finish(`${tr} değil`, '.'),
        en: finish(en.replace('want', 'do not want').replace('am', 'am not').replace('are', 'are not'), '.'),
      }
    }
    return { tr: finish(tr, '.'), en: finish(en, '.') }
  }

  if (object === 'SU' && !verb) {
    if (negated || tokens.includes('YOK')) return { tr: 'Su yok.', en: 'There is no water.' }
    return { tr: `${subjectLabel} su istiyorum.`.replace('Ben su istiyorum.', 'Su istiyorum.'), en: 'I want water.' }
  }

  if (tokens.includes('VAR') || tokens.includes('YOK')) {
    const topic = place ?? person ?? object ?? state
    if (topic) {
      const name = DISPLAY[topic]
      const english = englishWord(topic)
      return tokens.includes('YOK')
        ? { tr: `${name} yok.`, en: `There is no ${english}.` }
        : { tr: `${name} var.`, en: `There is ${english}.` }
    }
  }

  if (negated && tokens.length === 1) {
    return { tr: 'Hayır.', en: 'No.' }
  }

  const clauses = tokens.filter((token) => EXACT[token])
  if (clauses.length >= 2 && clauses.length === tokens.length) {
    const parts = clauses.map((token) => EXACT[token])
    return {
      tr: parts.map((part) => part.tr).join(' '),
      en: parts.map((part) => part.en).join(' '),
    }
  }

  if (negated) {
    const topic = tokens.find((token) => !NEGATIONS.has(token) && !SUBJECTS.has(token))
    if (topic && EXACT[topic]) {
      return { tr: `${EXACT[topic].tr} Hayır.`, en: `${EXACT[topic].en} No.` }
    }
    if (topic) return { tr: `${DISPLAY[topic] ?? topic} yok.`, en: `There is no ${englishWord(topic)}.` }
    return { tr: 'Hayır.', en: 'No.' }
  }

  if (wantsHelp) {
    return { tr: `${subjectLabel} yardıma ihtiyacım var.`.replace('Ben yardıma ihtiyacım var.', 'Yardıma ihtiyacım var.'), en: 'I need help.' }
  }

  const words = tokens.map((token) => DISPLAY[token] ?? token)
  if (tokens.length === 1 && SUBJECTS.has(tokens[0])) {
    const en = tokens[0] === 'SEN' ? 'You.' : tokens[0] === 'BİZ' ? 'We.' : 'Me.'
    return { tr: finish(words[0], '.'), en }
  }
  if (words.length === 1) {
    return {
      tr: finish(words[0], question ? '?' : '.'),
      en: finish(englishWord(tokens[0]), question ? '?' : '.'),
    }
  }
  return {
    tr: finish(words.join(' '), question ? '?' : '.'),
    en: finish(tokens.map(englishWord).join(' '), question ? '?' : '.'),
  }
}

export function buildTidSentence(labels: string[]): BuiltSentence {
  const tokens = labels.map(canonicalSign).filter(Boolean)
  if (tokens.length === 0) return { tokens, turkish: '', english: '' }

  const exact = EXACT[tokens.join(' ')]
  if (exact) return { tokens, turkish: exact.tr, english: exact.en }

  const built = fallback(tokens)
  return { tokens, turkish: built.tr, english: built.en }
}

export function sentenceForTarget(built: BuiltSentence, target: 'TR' | 'EN'): string {
  return target === 'EN' ? built.english : built.turkish
}
