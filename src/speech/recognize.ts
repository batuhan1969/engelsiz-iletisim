export type SpeechLang = 'tr-TR' | 'en-US'

type SpeechResult = {
  isFinal: boolean
  0?: { transcript: string }
}

type RecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  onresult: ((event: { results: ArrayLike<SpeechResult> }) => void) | null
  onerror: ((event: { error?: string }) => void) | null
  onend: (() => void) | null
}

type RecognitionCtor = new () => RecognitionLike

function recognitionCtor(): RecognitionCtor | null {
  const host = window as Window & {
    SpeechRecognition?: RecognitionCtor
    webkitSpeechRecognition?: RecognitionCtor
  }
  return host.SpeechRecognition ?? host.webkitSpeechRecognition ?? null
}

export function speechRecognitionSupported(): boolean {
  return typeof window !== 'undefined' && recognitionCtor() !== null
}

export function startSpeechRecognition(
  lang: SpeechLang,
  handlers: {
    onText: (text: string, final: boolean) => void
    onError: (message: string) => void
    onEnd: () => void
  },
): () => void {
  const Ctor = recognitionCtor()
  if (!Ctor) {
    handlers.onError('Bu tarayıcı konuşma tanımayı desteklemiyor.')
    handlers.onEnd()
    return () => undefined
  }

  const recognition = new Ctor()
  recognition.lang = lang
  recognition.continuous = false
  recognition.interimResults = true
  recognition.onresult = (event) => {
    const parts: string[] = []
    let final = false
    for (let index = 0; index < event.results.length; index += 1) {
      const result = event.results[index]
      const transcript = result?.[0]?.transcript?.trim() ?? ''
      if (transcript) parts.push(transcript)
      if (result?.isFinal) final = true
    }
    const text = parts.join(' ').trim()
    if (!text) return
    handlers.onText(text, final)
  }
  recognition.onerror = (event) => {
    handlers.onError(event.error === 'not-allowed' ? 'Mikrofon izni verilmedi.' : 'Konuşma tanıma başarısız oldu.')
  }
  recognition.onend = () => handlers.onEnd()
  recognition.start()
  return () => recognition.stop()
}
