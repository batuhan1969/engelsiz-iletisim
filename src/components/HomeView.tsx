import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { translateText } from '../i18n/phrases'
import { clipForToken, type AvatarClip } from '../sign/motions'
import { SignAvatar } from '../sign/SignAvatar'
import { glossSentence, type GlossToken } from '../sign/tidGloss'
import {
  speechRecognitionSupported,
  startSpeechRecognition,
  type SpeechLang,
} from '../speech/recognize'
import { speakText, stopSpeaking } from '../speech/tts'
import { useAppState } from '../state/AppState'
import { BrandFooter } from './BrandFooter'
import { CameraStage } from './CameraStage'
import { LiveTranslate } from './LiveTranslate'
import { Waveform } from './Waveform'

const PHRASES = ['Merhaba', 'Teşekkürler', 'Evet', 'Hayır', 'Yardım'] as const
const GREETING = 'Merhaba'

const GREETING_KEY = 'atlas-home-greeted'

export function HomeView() {
  const { homeHero, setHomeHero, homeSignRequest, clearHomeSignRequest, samples, logTranslation } =
    useAppState()
  const [text, setText] = useState('')
  const [speechLang, setSpeechLang] = useState<SpeechLang>('tr-TR')
  const [listening, setListening] = useState(false)
  const [speechNote, setSpeechNote] = useState(
    speechRecognitionSupported()
      ? 'Konuşun veya yazın; avatar yukarıda işaretler.'
      : 'Bu tarayıcı konuşma tanımayı desteklemiyor. Cümleyi yazarak çevirebilirsiniz.',
  )
  const [tokens, setTokens] = useState<GlossToken[]>([])
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [playId, setPlayId] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [sourceText, setSourceText] = useState('')
  const [controlsOpen, setControlsOpen] = useState(false)
  const [sceneCompact, setSceneCompact] = useState(false)
  const [scrollCompact, setScrollCompact] = useState(false)
  const [userExpanded, setUserExpanded] = useState(false)
  const stopListenRef = useRef<(() => void) | null>(null)
  const spokenRef = useRef('')
  const playedSpeechRef = useRef(false)

  const clips = useMemo(() => tokens.map((token) => clipForToken(token, samples)), [tokens, samples])
  const current: AvatarClip | null = clips[index] ?? null
  const translated = useMemo(() => translateText(sourceText, 'EN'), [sourceText])

  const convertAndPlay = useCallback(
    (value: string) => {
      const trimmed = value.trim()
      if (!trimmed) return
      const result = glossSentence(trimmed)
      setText(trimmed)
      setSourceText(trimmed)
      setTokens(result.tokens)
      setIndex(0)
      setPlayId((currentId) => currentId + 1)
      setPlaying(result.tokens.length > 0)
      logTranslation(trimmed)
    },
    [logTranslation],
  )

  useEffect(() => {
    if (homeHero !== 'avatar') return
    if (homeSignRequest) return
    if (sessionStorage.getItem(GREETING_KEY) === '1') return
    const timer = window.setTimeout(() => {
      sessionStorage.setItem(GREETING_KEY, '1')
      convertAndPlay(GREETING)
    }, 900)
    return () => window.clearTimeout(timer)
  }, [convertAndPlay, homeHero, homeSignRequest])

  useEffect(() => {
    if (!homeSignRequest) return
    sessionStorage.setItem(GREETING_KEY, '1')
    convertAndPlay(homeSignRequest.text)
    clearHomeSignRequest()
  }, [clearHomeSignRequest, convertAndPlay, homeSignRequest])

  useEffect(() => {
    return () => stopListenRef.current?.()
  }, [])

  useEffect(() => {
    const bar = document.querySelector('.top-bar')
    const applyOffset = () => {
      const height = bar instanceof HTMLElement ? Math.round(bar.getBoundingClientRect().height) : 72
      document.documentElement.style.setProperty('--home-sticky-top', `${height + 10}px`)
    }
    applyOffset()
    const observer = bar instanceof HTMLElement ? new ResizeObserver(applyOffset) : null
    if (bar instanceof HTMLElement) observer?.observe(bar)

    const onScroll = () => {
      const next = (window.scrollY || document.documentElement.scrollTop) > 28
      setScrollCompact(next)
      if (!next) setUserExpanded(false)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    document.addEventListener('scroll', onScroll, { passive: true, capture: true })
    window.addEventListener('resize', applyOffset)
    return () => {
      observer?.disconnect()
      window.removeEventListener('scroll', onScroll)
      document.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', applyOffset)
    }
  }, [])

  const toggleListen = () => {
    if (listening) {
      stopListenRef.current?.()
      setListening(false)
      return
    }
    if (!speechRecognitionSupported()) {
      setSpeechNote('Bu tarayıcı konuşma tanımayı desteklemiyor. Cümleyi yazarak çevirebilirsiniz.')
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
        setSpeechNote('Konuşun veya yazın; avatar yukarıda işaretler.')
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

  const replayGreeting = () => {
    setHomeHero('avatar')
    convertAndPlay(GREETING)
  }

  const replayCurrent = () => {
    setHomeHero('avatar')
    if (tokens.length === 0) {
      convertAndPlay(sourceText || GREETING)
      return
    }
    setIndex(0)
    setPlayId((currentId) => currentId + 1)
    setPlaying(true)
  }

  const speakCurrent = () => {
    if (!translated.trim()) return
    speakText(translated, 'EN')
  }

  const signing = homeHero === 'avatar' && playing && Boolean(current)
  const avatarFollow = homeHero === 'avatar'
  const compact = avatarFollow && (sceneCompact || (scrollCompact && !userExpanded))
  const sceneAction = compact ? 'Büyüt' : 'Küçült'

  const onSceneAction = () => {
    if (compact) {
      setSceneCompact(false)
      setUserExpanded(window.scrollY > 28)
      return
    }
    setSceneCompact(true)
    setUserExpanded(false)
  }

  return (
    <>
      <section
        className={`home-hero ${avatarFollow ? 'is-pinned' : ''} ${compact ? 'is-compact' : ''}`}
        aria-labelledby="anasayfa-sahne"
      >
        {avatarFollow ? (
          <button
            type="button"
            className="scene-pin"
            aria-pressed={compact}
            aria-label={compact ? 'Sahneyi büyüt' : 'Sahneyi küçült'}
            title={compact ? 'Sahneyi büyüt' : 'Sahne sabit kalır, küçült'}
            onClick={onSceneAction}
          >
            {sceneAction}
          </button>
        ) : null}
        <div className="home-hero-head">
          <div>
            <p className="eyebrow">İşaret dili</p>
            <h2 id="anasayfa-sahne">{homeHero === 'avatar' ? '3D Avatar' : 'Canlı kamera'}</h2>
          </div>
          <div className="home-hero-tools">
            <div className="hero-toggle" role="group" aria-label="Anasayfa sahnesi">
              <button
                type="button"
                className={homeHero === 'avatar' ? 'active' : ''}
                aria-pressed={homeHero === 'avatar'}
                onClick={() => setHomeHero('avatar')}
              >
                3D Avatar
              </button>
              <button
                type="button"
                className={homeHero === 'camera' ? 'active' : ''}
                aria-pressed={homeHero === 'camera'}
                onClick={() => setHomeHero('camera')}
              >
                Kamera
              </button>
            </div>
            <button
              type="button"
              className={`icon-btn home-controls-btn ${controlsOpen ? 'is-on' : ''}`}
              aria-expanded={controlsOpen}
              aria-controls="anasayfa-kontroller"
              aria-label="Sahne ayarları"
              onClick={() => setControlsOpen((open) => !open)}
            >
              ⚙
            </button>
          </div>
        </div>

        {controlsOpen ? (
          <div className="home-controls" id="anasayfa-kontroller">
            {homeHero === 'avatar' ? (
              <>
                <label className="lang-pill">
                  <span>Konuşma dili</span>
                  <select
                    value={speechLang}
                    aria-label="Konuşma tanıma dili"
                    onChange={(event) => setSpeechLang(event.target.value as SpeechLang)}
                  >
                    <option value="tr-TR">tr-TR</option>
                    <option value="en-US">en-US</option>
                  </select>
                </label>
                <button type="button" className="btn ghost" onClick={replayGreeting}>
                  Selamı tekrarla
                </button>
                <p className="muted small">{speechNote}</p>
                {current?.fromStudio ? <span className="badge ok">Stüdyo kaydından oynatılıyor</span> : null}
              </>
            ) : (
              <p className="muted small">Kamera ayrıntıları, demo ve iskelet bu panel açıkken görünür.</p>
            )}
          </div>
        ) : null}

        {homeHero === 'avatar' ? (
          <div className="home-avatar-stage">
            <div className="home-avatar-frame">
              {controlsOpen ? (
                <div className={`live-pill home-live ${signing ? 'on' : ''}`} aria-live="polite">
                  <span className="live-dot" />
                  {signing && current ? `Canlı Çeviri · ${current.gloss}` : 'Sunuma hazır'}
                </div>
              ) : null}
              <SignAvatar
                frames={playing ? (current?.frames ?? []) : []}
                nextFrames={playing ? (clips[index + 1]?.frames ?? []) : []}
                playing={playing}
                speed={speed}
                face={playing ? (current?.face ?? 'neutral') : 'smile'}
                gloss={playing ? (current?.gloss ?? '') : ''}
                resetKey={`${playId}-${index}`}
                showTools={controlsOpen}
                onSpeedChange={setSpeed}
                onReplay={replayCurrent}
                onEnded={() => {
                  if (index < clips.length - 1) {
                    setIndex((currentIndex) => currentIndex + 1)
                    setPlayId((currentId) => currentId + 1)
                  } else {
                    setPlaying(false)
                  }
                }}
              />
            </div>
            {controlsOpen && tokens.length > 0 ? (
              <div className="home-gloss" aria-live="polite">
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
              </div>
            ) : null}
          </div>
        ) : (
          <CameraStage compact showDetails={controlsOpen} />
        )}
      </section>

      {homeHero === 'avatar' ? (
        <div className="home-primary">
        <section className="speech-model" aria-labelledby="konusma-modeli">
          <div className="speech-model-head">
            <div>
              <p className="eyebrow">Konuş veya yaz</p>
              <h2 id="konusma-modeli">Cümle girişi</h2>
            </div>
          </div>

          <div className="speech-model-input">
            <button
              type="button"
              className={`mic-btn ${listening ? 'listening' : ''}`}
              onClick={toggleListen}
              aria-pressed={listening}
              aria-label={listening ? 'Dinlemeyi durdur' : 'Mikrofon ile konuş'}
            >
              <span>{listening ? 'Dur' : 'Mic'}</span>
            </button>
            <label className="produce-input">
              Cümle
              <textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                rows={2}
                placeholder="Konuşun veya yazın: Merhaba"
                aria-label="İşaret diline çevrilecek cümle"
              />
            </label>
          </div>

          <div className="chip-row">
            {PHRASES.map((phrase) => (
              <button
                key={phrase}
                type="button"
                className="chip"
                onClick={() => convertAndPlay(phrase)}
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
              İşaret Diline Çevir
            </button>
            {controlsOpen ? (
              <Waveform live={listening || playing} intensity={listening ? 0.9 : playing ? 0.55 : 0.12} />
            ) : null}
          </div>
        </section>
        <section className="translate-card home-translate" aria-live="polite">
          <div className="translate-col">
            <p className="col-label">İşaret Dili</p>
            <strong className="sign-now sentence-main">{sourceText || 'Cümle bekleniyor...'}</strong>
          </div>
          <div className="translate-arrow" aria-hidden="true">
            →
          </div>
          <div className="translate-col">
            <p className="col-label">Çeviri · TR → EN</p>
            <div className="col-head">
              <strong className="sign-now sentence-main">{translated || '—'}</strong>
              <button
                type="button"
                className="icon-btn"
                onClick={speakCurrent}
                disabled={!translated.trim()}
                aria-label="Çeviriyi seslendir"
              >
                ♪
              </button>
            </div>
            <div className="toolbar-actions">
              <button type="button" className="btn ghost" onClick={speakCurrent} disabled={!translated.trim()}>
                Seslendir
              </button>
              <button type="button" className="btn ghost" onClick={stopSpeaking}>
                Sesi durdur
              </button>
            </div>
          </div>
        </section>
        </div>
      ) : null}

      {homeHero === 'camera' ? <LiveTranslate showDetails={controlsOpen} /> : null}

      <BrandFooter />
    </>
  )
}
