import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { clipForToken, type AvatarClip } from '../sign/motions'
import { SignAvatar } from '../sign/SignAvatar'
import { glossSentence, type GlossToken } from '../sign/tidGloss'
import {
  speechRecognitionSupported,
  startSpeechRecognition,
  type SpeechLang,
} from '../speech/recognize'
import { useAppState } from '../state/AppState'
import { Waveform } from './Waveform'

const STARTERS = [
  'Merhaba, nasılsın?',
  'Yardım eder misin?',
  'Teşekkürler, iyiyim',
  'Evet, anladım',
  'Acil doktor lazım',
]

const SPEEDS = [0.5, 0.75, 1, 1.25] as const

export function SignProduce() {
  const { samples } = useAppState()
  const [text, setText] = useState('')
  const [speechLang, setSpeechLang] = useState<SpeechLang>('tr-TR')
  const [listening, setListening] = useState(false)
  const [speechNote, setSpeechNote] = useState(
    speechRecognitionSupported()
      ? 'Mikrofon ile Türkçe veya İngilizce konuşabilirsiniz.'
      : 'Bu tarayıcı canlı konuşma tanımayı desteklemiyor. Cümleyi yazarak çevirebilirsiniz.',
  )
  const [tokens, setTokens] = useState<GlossToken[]>([])
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1)
  const [playId, setPlayId] = useState(0)
  const stopListenRef = useRef<(() => void) | null>(null)
  const spokenRef = useRef('')
  const playedSpeechRef = useRef(false)

  const clips = useMemo(() => tokens.map((token) => clipForToken(token, samples)), [tokens, samples])
  const current: AvatarClip | null = clips[index] ?? null

  const convertAndPlay = useCallback(
    (value: string) => {
      const result = glossSentence(value)
      setTokens(result.tokens)
      setIndex(0)
      setPlayId((currentId) => currentId + 1)
      setPlaying(result.tokens.length > 0)
    },
    [],
  )

  useEffect(() => {
    return () => stopListenRef.current?.()
  }, [])

  const toggleListen = () => {
    if (listening) {
      stopListenRef.current?.()
      setListening(false)
      return
    }
    if (!speechRecognitionSupported()) {
      setSpeechNote('Bu tarayıcı canlı konuşma tanımayı desteklemiyor. Cümleyi yazarak çevirebilirsiniz.')
      return
    }
    setListening(true)
    setSpeechNote('Dinleniyor…')
    spokenRef.current = ''
    playedSpeechRef.current = false
    stopListenRef.current = startSpeechRecognition(speechLang, {
      onText: (transcript, final) => {
        spokenRef.current = transcript
        setText(transcript)
        if (final) {
          playedSpeechRef.current = true
          convertAndPlay(transcript)
        }
      },
      onError: (message) => setSpeechNote(message),
      onEnd: () => {
        setListening(false)
        if (!playedSpeechRef.current && spokenRef.current.trim()) {
          convertAndPlay(spokenRef.current)
        }
      },
    })
  }

  const jumpTo = (nextIndex: number) => {
    setIndex(nextIndex)
    setPlayId((currentId) => currentId + 1)
    setPlaying(true)
  }

  return (
    <div className="produce-layout">
      <section className="panel">
        <p className="eyebrow">Faz 2 · İşaret Üret</p>
        <h2>Konuşma ve metinden TİD</h2>
        <p className="muted">
          Türkçe veya İngilizce cümle TİD gloss dizisine çevrilir. Stüdyoda kayıtlı etiket varsa avatar o
          iskeleti oynatır; diğer işaretler yerleşik hareket ve parmak alfabesiyle gösterilir.
        </p>

        <label className="produce-input">
          Cümle
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={3}
            placeholder="Örn. Merhaba, nasılsın?"
            aria-label="İşaret diline çevrilecek cümle"
          />
        </label>

        <div className="chip-row">
          {STARTERS.map((phrase) => (
            <button
              key={phrase}
              type="button"
              className="chip"
              onClick={() => {
                setText(phrase)
                convertAndPlay(phrase)
              }}
            >
              {phrase}
            </button>
          ))}
        </div>

        <div className="produce-actions">
          <button
            type="button"
            className="btn primary"
            onClick={() => convertAndPlay(text)}
            disabled={!text.trim()}
          >
            İşaret Diline Çevir & Oynat
          </button>
          <label className="lang-pill">
            <span className="sr-only">Konuşma dili</span>
            <select
              value={speechLang}
              aria-label="Konuşma tanıma dili"
              onChange={(event) => setSpeechLang(event.target.value as SpeechLang)}
            >
              <option value="tr-TR">tr-TR</option>
              <option value="en-US">en-US</option>
            </select>
          </label>
          <button
            type="button"
            className={`mic-btn small ${listening ? 'listening' : ''}`}
            onClick={toggleListen}
            aria-pressed={listening}
            aria-label={listening ? 'Dinlemeyi durdur' : 'Mikrofon ile konuş'}
          >
            <span>{listening ? 'Dur' : 'Mic'}</span>
          </button>
        </div>
        <Waveform live={listening} intensity={listening ? 0.9 : 0.15} />
        <p className="muted small">{speechNote}</p>

        <h3>TİD Gloss</h3>
        {tokens.length === 0 ? (
          <p className="muted">Çevrilen işaretler burada sıralanır. Bir karta tıklayarak o işarete geçebilirsiniz.</p>
        ) : (
          <div className="chip-row" role="list">
            {tokens.map((token, tokenIndex) => (
              <button
                key={`${token.gloss}-${tokenIndex}`}
                type="button"
                className={`chip ${tokenIndex === index ? 'selected' : ''}`}
                onClick={() => jumpTo(tokenIndex)}
              >
                {token.gloss}
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="panel avatar-panel">
        <div className="translate-head">
          <h2>TİD avatar</h2>
          {current?.fromStudio ? <span className="badge ok">Stüdyo kaydından oynatılıyor</span> : null}
        </div>
        <SignAvatar
          frames={current?.frames ?? []}
          nextFrames={clips[index + 1]?.frames ?? []}
          playing={playing}
          speed={speed}
          face={current?.face ?? 'neutral'}
          gloss={current?.gloss ?? ''}
          resetKey={`${playId}-${index}`}
          onSpeedChange={(value) => setSpeed(value as (typeof SPEEDS)[number])}
          onReplay={() => {
            setIndex(0)
            setPlayId((currentId) => currentId + 1)
            setPlaying(true)
          }}
          onEnded={() => {
            if (index < clips.length - 1) {
              setIndex((currentIndex) => currentIndex + 1)
              setPlayId((currentId) => currentId + 1)
            } else {
              setPlaying(false)
            }
          }}
        />
        <p className="caption">
          <strong>{current?.gloss ?? '—'}</strong>
          <span>{current?.description ?? 'Bir cümle çevirince avatar burada oynar.'}</span>
        </p>
        <div className="toolbar-actions">
          <button type="button" className="btn primary" onClick={() => setPlaying((value) => !value)} disabled={clips.length === 0}>
            {playing ? 'Duraklat' : 'Oynat'}
          </button>
          <button
            type="button"
            className="btn ghost"
            disabled={clips.length === 0}
            onClick={() => {
              setIndex(0)
              setPlayId((currentId) => currentId + 1)
              setPlaying(true)
            }}
          >
            Tekrar
          </button>
          <label className="speed-select">
            Hız
            <select value={speed} onChange={(event) => setSpeed(Number(event.target.value) as (typeof SPEEDS)[number])}>
              {SPEEDS.map((value) => (
                <option key={value} value={value}>
                  {value}x
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>
    </div>
  )
}
