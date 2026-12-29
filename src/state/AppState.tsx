import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  GEMINI_SETTINGS_EVENT,
  canUseGemini,
  isGeminiEnabled,
  loadGeminiApiKey,
  enhanceGlossSentenceDetailed,
  geminiLangFromTarget,
} from '../ai/geminiSentence'
import { isStarterLabel, mergeStarterLabels } from '../data/tidStarter'
import { createSeedDataset } from '../data/synthetic'
import { useVision } from '../hooks/useVision'
import { translateText } from '../i18n/phrases'
import { buildTidSentence, sentenceForTarget } from '../sign/tidSentenceBuilder'
import { speakText } from '../speech/tts'
import { expandDatasetDeterministic } from '../ml/augment'
import { samplesToFeatures } from '../ml/dataset'
import {
  AUTO_SAMPLE_MIN_CONFIDENCE,
  AUTO_SAMPLE_PER_LABEL_INTERVAL_MS,
  applyTransitionBoost,
  autoSamplesOverCap,
  clearTransitions,
  countAutoSamples,
  countTransitions,
  isAutoSample,
  loadSelfLearningEnabled,
  loadTransitions,
  recentAutoSamplesForLabel,
  recordTransition,
  saveSelfLearningEnabled,
  saveTransitions,
  type TransitionTable,
} from '../ml/selfLearning'
import { PredictionSmoother, SentenceAssembler, predictFrames, type Classifier } from '../ml/inference'
import { trainKnn } from '../ml/knn'
import { disposeMlp, loadMlp, saveMlp } from '../ml/neural'
import { trainPipeline } from '../ml/train'
import { normalizeStoredSample, normalizeStoredSamples } from '../vision/handedness'
import {
  deleteSample,
  loadFeedbackStats,
  loadLabels,
  loadSamples,
  loadSettings,
  markSeeded,
  saveSamples,
  replaceSamples,
  saveFeedbackStats,
  saveLabels,
  saveSample,
  saveSettings,
  wasSeeded,
} from '../storage/db'
import { loadFavorites, loadHistory, saveFavorites, saveHistory } from '../storage/library'
import {
  buildTrainingBackup,
  downloadTrainingBackup,
  loadTrainingBackup,
  mergeTransitions,
  parseTrainingBackup,
  requestPersistentStorage,
  saveTrainingBackup,
  type TrainingBackup,
} from '../storage/trainingBackup'
import type {
  AppSettings,
  AugmentMultiplier,
  FeedbackStats,
  FrameObservation,
  LibraryEntry,
  ModelKind,
  Prediction,
  SkeletonSample,
  TrainMetrics,
} from '../types'

function readModelMeta(): unknown | null {
  try {
    const raw = localStorage.getItem('engelsiz.modelMeta')
    return raw ? (JSON.parse(raw) as unknown) : null
  } catch {
    return null
  }
}

type StoredModelMeta = TrainMetrics & {
  labelCount?: number
  augmentMultiplier?: AugmentMultiplier
}

export type SentenceSource = 'local' | 'gemini'
export type GeminiLiveState = 'idle' | 'loading' | 'ok' | 'error'

export type TabId = 'home' | 'studio' | 'produce' | 'emergency' | 'history' | 'favorites' | 'settings' | 'admin'
export type HomeHero = 'avatar' | 'camera'
export type HomeSignRequest = { text: string; id: number }

type AppStateValue = {
  tab: TabId
  setTab: (tab: TabId) => void
  homeHero: HomeHero
  setHomeHero: (hero: HomeHero) => void
  homeSignRequest: HomeSignRequest | null
  clearHomeSignRequest: () => void
  openHomeSigning: (phrase?: string) => void
  studioFocus: 'top' | 'model'
  modelJump: number
  openModeling: () => void
  labels: string[]
  activeLabel: string
  setActiveLabel: (label: string) => void
  samples: SkeletonSample[]
  settings: AppSettings
  metrics: TrainMetrics | null
  liveHistory: TrainMetrics['history']
  training: boolean
  trainError: string | null
  prediction: Prediction & { stable: boolean; rawLabel: string }
  sentence: string
  sentenceEnglish: string
  sentenceSource: SentenceSource
  geminiState: GeminiLiveState
  geminiError: string
  enhanceWithGeminiNow: () => void
  signTokens: string[]
  sentenceFinal: boolean
  setSentence: (value: string) => void
  clearSentence: () => void
  feedback: FeedbackStats
  seededNotice: boolean
  vision: ReturnType<typeof useVision>
  recordOverlay: string | null
  setRecordOverlay: (value: string | null) => void
  history: LibraryEntry[]
  favorites: LibraryEntry[]
  addLabel: (label: string) => void
  removeLabel: (label: string) => void
  addSample: (sample: SkeletonSample) => Promise<void>
  removeSample: (id: string) => Promise<void>
  importSamples: (labels: string[], samples: SkeletonSample[], replace: boolean) => Promise<void>
  clearSeedSamples: () => Promise<void>
  exportTrainingBackup: () => TrainingBackup
  importTrainingBackup: (raw: string) => Promise<{ words: number; samples: number }>
  backupRestoredNotice: string | null
  dismissBackupRestoredNotice: () => void
  updateSettings: (patch: Partial<AppSettings>) => void
  train: (kind?: ModelKind) => Promise<boolean>
  markCorrect: () => Promise<void>
  markWrong: (correctLabel: string) => Promise<void>
  selfLearningEnabled: boolean
  setSelfLearningEnabled: (enabled: boolean) => void
  autoSampleCount: number
  transitionCount: number
  resetAutoLearning: () => Promise<void>
  dismissSeedNotice: () => void
  logTranslation: (sourceText: string, translatedText?: string) => void
  toggleFavorite: (sourceText: string, translatedText?: string) => void
  removeFavorite: (id: string) => void
  removeHistory: (id: string) => void
  clearHistory: () => void
  isFavorite: (sourceText: string) => boolean
}

const AppStateContext = createContext<AppStateValue | null>(null)

const emptyPrediction: Prediction & { stable: boolean; rawLabel: string } = {
  label: '',
  confidence: 0,
  scores: [],
  stable: false,
  rawLabel: '',
}

function cloneFrames(frames: FrameObservation[]): FrameObservation[] {
  return frames.map((frame) => ({
    timestamp: frame.timestamp,
    pose: frame.pose
      ? { landmarks: frame.pose.landmarks.map((point) => ({ ...point })) }
      : null,
    hands: frame.hands.map((hand) => ({
      ...hand,
      landmarks: hand.landmarks.map((point) => ({ ...point })),
    })),
  }))
}

function makeEntry(
  sourceText: string,
  targetLang: AppSettings['targetLang'],
  translatedText?: string,
): LibraryEntry {
  return {
    id: crypto.randomUUID(),
    sourceText,
    translatedText: translatedText ?? translateText(sourceText, targetLang),
    targetLang,
    createdAt: new Date().toISOString(),
  }
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [tab, setTabState] = useState<TabId>('home')
  const [homeHero, setHomeHero] = useState<HomeHero>('avatar')
  const [homeSignRequest, setHomeSignRequest] = useState<HomeSignRequest | null>(null)
  const [studioFocus, setStudioFocus] = useState<'top' | 'model'>('top')
  const [modelJump, setModelJump] = useState(0)
  const visionActive = tab === 'studio' || (tab === 'home' && homeHero === 'camera')
  const [labels, setLabels] = useState<string[]>(() => mergeStarterLabels(loadLabels()))
  const [activeLabel, setActiveLabelState] = useState('Merhaba')
  const [samples, setSamples] = useState<SkeletonSample[]>([])
  const [selfLearningEnabled, setSelfLearningEnabledState] = useState<boolean>(() => loadSelfLearningEnabled())
  const [transitions, setTransitions] = useState<TransitionTable>(() => loadTransitions())
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings())
  const vision = useVision(visionActive, settings.showSkeleton)
  const [metrics, setMetrics] = useState<TrainMetrics | null>(null)
  const [liveHistory, setLiveHistory] = useState<TrainMetrics['history']>([])
  const [training, setTraining] = useState(false)
  const [trainError, setTrainError] = useState<string | null>(null)
  const [prediction, setPrediction] = useState<Prediction & { stable: boolean; rawLabel: string }>(
    emptyPrediction,
  )
  const [sentence, setSentenceState] = useState('')
  const [sentenceEnglish, setSentenceEnglish] = useState('')
  const [sentenceSource, setSentenceSource] = useState<SentenceSource>('local')
  const [geminiState, setGeminiState] = useState<GeminiLiveState>('idle')
  const [geminiError, setGeminiError] = useState('')
  const [signTokens, setSignTokens] = useState<string[]>([])
  const [sentenceFinal, setSentenceFinal] = useState(false)
  const [feedback, setFeedback] = useState<FeedbackStats>(() => loadFeedbackStats())
  const [seededNotice, setSeededNotice] = useState(false)
  const [backupRestoredNotice, setBackupRestoredNotice] = useState<string | null>(null)
  const bootedRef = useRef(false)
  const [recordOverlay, setRecordOverlay] = useState<string | null>(null)
  const [history, setHistory] = useState<LibraryEntry[]>(() => loadHistory())
  const [favorites, setFavorites] = useState<LibraryEntry[]>(() => loadFavorites())
  const classifierRef = useRef<Classifier>({ knn: null, mlp: null, preferred: 'knn' })
  const smootherRef = useRef(new PredictionSmoother(8, 5, settings.confidenceThreshold))
  const assemblerRef = useRef(new SentenceAssembler())
  const lastUiPredict = useRef(0)
  const samplesRef = useRef(samples)
  const selfLearningRef = useRef(selfLearningEnabled)
  const transitionsRef = useRef(transitions)
  const lastAutoSaveRef = useRef<Record<string, number>>({})
  const autoSaveBusyRef = useRef(false)
  const labelsRef = useRef(labels)
  const settingsRef = useRef(settings)
  const sentenceRef = useRef(sentence)
  const sentenceEnglishRef = useRef(sentenceEnglish)
  const signTokensRef = useRef(signTokens)
  const geminiAbortRef = useRef<AbortController | null>(null)
  const geminiTimerRef = useRef<number | null>(null)
  const geminiRequestKeyRef = useRef('')
  const sentenceSourceRef = useRef<SentenceSource>('local')
  const geminiInFlightKeyRef = useRef('')
  const sentenceEditedRef = useRef(false)
  samplesRef.current = samples
  selfLearningRef.current = selfLearningEnabled
  transitionsRef.current = transitions
  labelsRef.current = labels
  settingsRef.current = settings
  sentenceRef.current = sentence
  sentenceEnglishRef.current = sentenceEnglish
  signTokensRef.current = signTokens

  const cancelGeminiEnhance = () => {
    if (geminiTimerRef.current !== null) {
      window.clearTimeout(geminiTimerRef.current)
      geminiTimerRef.current = null
    }
    geminiAbortRef.current?.abort()
    geminiAbortRef.current = null
    geminiInFlightKeyRef.current = ''
  }

  const updateSentenceSource = (source: SentenceSource) => {
    sentenceSourceRef.current = source
    setSentenceSource(source)
  }

  const runGeminiEnhance = async (tokens: string[], requestKey: string, lang: 'tr' | 'en', checkTokens: boolean) => {
    const controller = new AbortController()
    geminiAbortRef.current = controller
    geminiInFlightKeyRef.current = requestKey
    setGeminiState('loading')
    setGeminiError('')
    const result = await enhanceGlossSentenceDetailed(tokens, lang, controller.signal).catch(() => null)
    if (geminiInFlightKeyRef.current === requestKey) geminiInFlightKeyRef.current = ''
    if (controller.signal.aborted || geminiRequestKeyRef.current !== requestKey) return
    if (checkTokens && signTokensRef.current.join('\u0001') !== tokens.join('\u0001')) return
    if (!result || !result.ok) {
      if (result && !result.ok && result.aborted) return
      updateSentenceSource('local')
      setGeminiState('error')
      const reason = result && !result.ok ? [result.message, result.detail].filter(Boolean).join(' · ') : ''
      setGeminiError(reason || 'Gemini yanıt vermedi.')
      return
    }
    if (lang === 'en') {
      sentenceEnglishRef.current = result.text
      setSentenceEnglish(result.text)
    } else {
      sentenceRef.current = result.text
      setSentenceState(result.text)
    }
    updateSentenceSource('gemini')
    setGeminiState('ok')
    setGeminiError('')
  }

  const scheduleGeminiEnhance = (tokens: string[], options: { force?: boolean; delay?: number } = {}) => {
    const lang = geminiLangFromTarget(settingsRef.current.targetLang)
    const requestKey = `${lang}|${tokens.join('\u0001')}`
    if (tokens.length === 0 || !canUseGemini()) {
      cancelGeminiEnhance()
      geminiRequestKeyRef.current = ''
      setGeminiState('idle')
      setGeminiError('')
      return
    }
    if (!options.force && requestKey === geminiRequestKeyRef.current) {
      if (sentenceSourceRef.current === 'gemini') return
      if (geminiInFlightKeyRef.current === requestKey || geminiTimerRef.current !== null) return
    }
    cancelGeminiEnhance()
    geminiRequestKeyRef.current = requestKey
    setGeminiState('loading')
    setGeminiError('')
    geminiTimerRef.current = window.setTimeout(() => {
      geminiTimerRef.current = null
      void runGeminiEnhance(tokens, requestKey, lang, true)
    }, options.delay ?? 420)
  }

  const enhanceWithGeminiNow = () => {
    const lang = geminiLangFromTarget(settingsRef.current.targetLang)
    const tokens = signTokensRef.current
    const text = (lang === 'en' ? sentenceEnglishRef.current : sentenceRef.current).trim() || sentenceRef.current.trim()
    const useTokens = tokens.length > 0 && !sentenceEditedRef.current
    const input = useTokens ? tokens : text ? [text] : []
    if (input.length === 0) return
    if (!canUseGemini()) {
      setGeminiState('error')
      setGeminiError(!loadGeminiApiKey() ? 'Gemini API anahtarı yok.' : !isGeminiEnabled() ? 'Gemini kapalı.' : 'Çevrimdışı.')
      return
    }
    cancelGeminiEnhance()
    const requestKey = `${lang}|now|${Date.now()}|${input.join('\u0001')}`
    geminiRequestKeyRef.current = requestKey
    void runGeminiEnhance(input, requestKey, lang, false)
  }

  const applyLocalSentence = (tokens: string[]) => {
    const built = buildTidSentence(tokens)
    signTokensRef.current = tokens
    sentenceEditedRef.current = false
    sentenceRef.current = built.turkish
    sentenceEnglishRef.current = built.english
    setSignTokens(tokens)
    setSentenceState(built.turkish)
    setSentenceEnglish(built.english)
    updateSentenceSource('local')
    scheduleGeminiEnhance(tokens)
    return built
  }

  const setSentence = (value: string) => {
    cancelGeminiEnhance()
    geminiRequestKeyRef.current = ''
    sentenceEditedRef.current = true
    sentenceRef.current = value
    setSentenceState(value)
    updateSentenceSource('local')
    setGeminiState('idle')
    setGeminiError('')
  }

  const clearSentence = () => {
    cancelGeminiEnhance()
    geminiRequestKeyRef.current = ''
    signTokensRef.current = []
    sentenceEditedRef.current = false
    setGeminiState('idle')
    setGeminiError('')
    assemblerRef.current.reset()
    sentenceRef.current = ''
    sentenceEnglishRef.current = ''
    setSentenceState('')
    setSentenceEnglish('')
    setSignTokens([])
    setSentenceFinal(false)
    updateSentenceSource('local')
  }

  const refreshKnn = useCallback((
    nextSamples: SkeletonSample[],
    nextLabels: string[],
    multiplier: AugmentMultiplier = settingsRef.current.augmentMultiplier,
  ) => {
    const expanded = nextSamples.length > 0 ? expandDatasetDeterministic(nextSamples, multiplier) : []
    const items = samplesToFeatures(expanded)
    const usedLabels = nextLabels.filter((label) => nextSamples.some((sample) => sample.label === label))
    classifierRef.current = {
      ...classifierRef.current,
      knn: items.length > 0 && usedLabels.length > 0 ? trainKnn(items, usedLabels) : null,
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function boot() {
      void requestPersistentStorage()
      let storedLabels = loadLabels()
      let stored = await loadSamples()

      // Auto-recovery: if IndexedDB lost the user's training samples (eviction,
      // cleared site data for the DB only) but the localStorage mirror still has
      // them, restore them before anything else touches the dataset.
      const mirror = loadTrainingBackup()
      const userStoredCount = stored.filter((sample) => sample.source !== 'synthetic-seed').length
      const mirrorUserSamples = mirror ? mirror.samples.filter((sample) => sample.source !== 'synthetic-seed') : []
      if (userStoredCount === 0 && mirror && mirrorUserSamples.length > 0) {
        const existingIds = new Set(stored.map((sample) => sample.id))
        const restored = mirrorUserSamples.filter((sample) => !existingIds.has(sample.id))
        stored = [...stored, ...restored]
        storedLabels = mergeStarterLabels([...storedLabels, ...mirror.labels])
        saveLabels(storedLabels)
        if (mirror.modelMeta && !localStorage.getItem('engelsiz.modelMeta')) {
          try {
            localStorage.setItem('engelsiz.modelMeta', JSON.stringify(mirror.modelMeta))
          } catch {
            // optional metadata
          }
        }
        if (Object.keys(mirror.signTransitions).length > 0 && Object.keys(loadTransitions()).length === 0) {
          saveTransitions(mirror.signTransitions)
          transitionsRef.current = mirror.signTransitions
          setTransitions(mirror.signTransitions)
        }
        const words = new Set(restored.map((sample) => sample.label)).size
        setBackupRestoredNotice(
          'Eğitim verileriniz otomatik yedekten geri yüklendi: ' + words + ' kelime ve ' + restored.length + ' örnek.',
        )
      }

      stored = stored.filter((sample) => !(sample.label === 'Çit' && sample.source === 'synthetic-seed'))
      const hasUserCit = stored.some((sample) => sample.label === 'Çit')
      if (!hasUserCit) {
        storedLabels = storedLabels.filter((label) => label !== 'Çit')
      }
      storedLabels = mergeStarterLabels(storedLabels)
      saveLabels(storedLabels)
      setLabels(storedLabels)

      const shouldSeed = !wasSeeded()
      if (shouldSeed) {
        const kept = stored.filter((sample) => sample.source !== 'synthetic-seed')
        stored = [...kept, ...createSeedDataset()]
      }
      const normalized = normalizeStoredSamples(stored)
      stored = normalized.samples
      await replaceSamples(stored)
      if (cancelled) return
      if (shouldSeed) {
        markSeeded()
        setSeededNotice(true)
      }
      storedLabels = mergeStarterLabels([
        ...storedLabels,
        ...stored.map((sample) => sample.label),
      ])
      saveLabels(storedLabels)
      labelsRef.current = storedLabels
      setLabels(storedLabels)
      samplesRef.current = stored
      setSamples(stored)
      setActiveLabelState((current) =>
        storedLabels.includes(current) ? current : (storedLabels[0] ?? 'Merhaba'),
      )
      refreshKnn(stored, storedLabels)
      bootedRef.current = true
      if (stored.some((sample) => sample.source !== 'synthetic-seed')) {
        saveTrainingBackup(
          buildTrainingBackup({
            labels: storedLabels,
            samples: stored,
            modelMeta: readModelMeta(),
            signTransitions: transitionsRef.current,
          }),
        )
      }

      const metaRaw = localStorage.getItem('engelsiz.modelMeta')
      if (metaRaw) {
        try {
          const meta = JSON.parse(metaRaw) as StoredModelMeta
          if (
            meta.augmentMultiplier === 1 ||
            meta.augmentMultiplier === 5 ||
            meta.augmentMultiplier === 10
          ) {
            refreshKnn(stored, storedLabels, meta.augmentMultiplier)
          }
          if (!cancelled && meta.trainedAt && Array.isArray(meta.labels)) {
            setMetrics(meta)
          }
          if (meta.kind === 'mlp') {
            const mlp = await loadMlp(meta.labels)
            if (mlp && !cancelled) {
              classifierRef.current = { ...classifierRef.current, mlp, preferred: 'mlp' }
            }
          } else if (!cancelled) {
            classifierRef.current = { ...classifierRef.current, mlp: null, preferred: 'knn' }
          }
        } catch {
          // Saved model is optional; k-NN remains available.
        }
      }
    }
    void boot()
    return () => {
      cancelled = true
    }
  }, [refreshKnn])

  useEffect(() => {
    smootherRef.current = new PredictionSmoother(8, 5, settings.confidenceThreshold)
  }, [settings.confidenceThreshold])

  const logTranslation = useCallback((sourceText: string, translatedText?: string) => {
    const trimmed = sourceText.trim()
    if (!trimmed) return
    const targetLang = settingsRef.current.targetLang
    setHistory((current) => {
      const last = current[0]
      if (last && last.sourceText === trimmed && last.targetLang === targetLang) return current
      const next = [makeEntry(trimmed, targetLang, translatedText), ...current].slice(0, 200)
      saveHistory(next)
      return next
    })
  }, [])

  useEffect(() => {
    const visionLive = vision.status.mode === 'camera' || vision.status.mode === 'demo'
    if (tab !== 'home' || homeHero !== 'camera' || !settings.liveRecognition || !visionLive) {
      setPrediction(emptyPrediction)
      smootherRef.current.reset()
      return
    }
    let cancelled = false
    const timer = window.setInterval(() => {
      const frames = vision.windowRef.current
      if (frames.length === 0) return
      void predictFrames(classifierRef.current, frames).then((visual) => {
        if (cancelled) return
        const latest = frames[frames.length - 1]
        const handsPresent =
          (latest?.hands.length ?? 0) > 0 && (latest?.hands[0]?.landmarks.length ?? 0) > 0
        let raw = visual
        if (selfLearningRef.current && handsPresent) {
          const current = assemblerRef.current.snapshot()
          const last = current[current.length - 1] ?? ''
          // If the sentence already ends with the visual top label, the previous
          // move is the token before it; otherwise it is the last token.
          const prevSign = last && last === visual.label ? (current[current.length - 2] ?? '') : last
          if (prevSign) raw = applyTransitionBoost(visual, prevSign, transitionsRef.current)
        }
        if (!handsPresent) smootherRef.current.reset()
        const smoothed = handsPresent
          ? smootherRef.current.push(raw)
          : { label: '', confidence: 0, scores: raw.scores, stable: false, rawLabel: '' }
        const now = Date.now()
        if (now - lastUiPredict.current > 80) {
          lastUiPredict.current = now
          setPrediction(smoothed)
        }
        const tick = assemblerRef.current.consider(
          smoothed.label,
          smoothed.stable,
          handsPresent,
          now,
        )
        if (tick.changed) {
          if (selfLearningRef.current && tick.tokens.length >= 2) {
            const prev = tick.tokens[tick.tokens.length - 2] ?? ''
            const next = tick.tokens[tick.tokens.length - 1] ?? ''
            const updated = recordTransition(transitionsRef.current, prev, next)
            transitionsRef.current = updated
            saveTransitions(updated)
            setTransitions(updated)
          }
          applyLocalSentence(tick.tokens)
          setSentenceFinal(false)
        }
        if (
          selfLearningRef.current &&
          handsPresent &&
          smoothed.stable &&
          smoothed.label &&
          smoothed.confidence >= AUTO_SAMPLE_MIN_CONFIDENCE
        ) {
          void maybeAutoLearn(smoothed.label, frames)
        }
        if (tick.finalize) {
          const targetLang = settingsRef.current.targetLang
          const spoken = sentenceForTarget(
            {
              tokens: tick.tokens,
              turkish: sentenceRef.current,
              english: sentenceEnglishRef.current,
            },
            targetLang,
          )
          setSentenceFinal(true)
          logTranslation(sentenceRef.current, spoken)
          if (settingsRef.current.autoSpeak) {
            speakText(spoken, targetLang)
          }
        }
      })
    }, 90)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [tab, homeHero, settings.liveRecognition, vision.windowRef, vision.status.mode, logTranslation])

  useEffect(() => {
    if (signTokensRef.current.length === 0) return
    geminiRequestKeyRef.current = ''
    scheduleGeminiEnhance(signTokensRef.current)
  }, [settings.targetLang])

  useEffect(() => {
    const syncGemini = () => {
      const tokens = signTokensRef.current
      if (tokens.length === 0) return
      if (!canUseGemini()) {
        cancelGeminiEnhance()
        geminiRequestKeyRef.current = ''
        const built = buildTidSentence(tokens)
        sentenceRef.current = built.turkish
        sentenceEnglishRef.current = built.english
        setSentenceState(built.turkish)
        setSentenceEnglish(built.english)
        updateSentenceSource('local')
        return
      }
      geminiRequestKeyRef.current = ''
      scheduleGeminiEnhance(tokens)
    }
    window.addEventListener(GEMINI_SETTINGS_EVENT, syncGemini)
    window.addEventListener('online', syncGemini)
    window.addEventListener('offline', syncGemini)
    return () => {
      window.removeEventListener(GEMINI_SETTINGS_EVENT, syncGemini)
      window.removeEventListener('online', syncGemini)
      window.removeEventListener('offline', syncGemini)
      cancelGeminiEnhance()
    }
  }, [])

  // Keep the localStorage mirror backup in sync with samples, labels and transitions.
  useEffect(() => {
    if (!bootedRef.current) return
    const id = window.setTimeout(() => {
      // Also mirror an intentional full clear (0 user samples), so deleted data
      // is not resurrected from an older backup on the next launch.
      saveTrainingBackup(
        buildTrainingBackup({
          labels,
          samples,
          modelMeta: readModelMeta(),
          signTransitions: transitions,
        }),
      )
    }, 800)
    return () => window.clearTimeout(id)
  }, [samples, labels, transitions])

  const exportTrainingBackup = (): TrainingBackup => {
    const backup = buildTrainingBackup({
      labels: labelsRef.current,
      samples: samplesRef.current,
      modelMeta: readModelMeta(),
      signTransitions: transitionsRef.current,
    })
    downloadTrainingBackup(backup)
    saveTrainingBackup(backup)
    return backup
  }

  const importTrainingBackup = async (raw: string): Promise<{ words: number; samples: number }> => {
    const backup = parseTrainingBackup(raw)
    if (!backup) throw new Error('Bu dosya geçerli bir Atlas Connect eğitim yedeği değil.')
    const incoming = backup.samples
      .filter((sample) => sample.source !== 'synthetic-seed')
      .map((sample) => normalizeStoredSample(sample))
    const existingIds = new Set(samplesRef.current.map((sample) => sample.id))
    const added = incoming.filter((sample) => !existingIds.has(sample.id))
    const mergedSamples = [...samplesRef.current, ...added]
    const mergedLabels = mergeStarterLabels([
      ...labelsRef.current,
      ...backup.labels,
      ...incoming.map((sample) => sample.label),
    ])
    persistLabels(mergedLabels)
    if (added.length > 0) await saveSamples(added)
    samplesRef.current = mergedSamples
    setSamples(mergedSamples)
    const mergedTransitions = mergeTransitions(transitionsRef.current, backup.signTransitions)
    transitionsRef.current = mergedTransitions
    saveTransitions(mergedTransitions)
    setTransitions(mergedTransitions)
    if (backup.modelMeta && !readModelMeta()) {
      try {
        localStorage.setItem('engelsiz.modelMeta', JSON.stringify(backup.modelMeta))
      } catch {
        // optional metadata
      }
    }
    refreshKnn(mergedSamples, mergedLabels)
    saveTrainingBackup(
      buildTrainingBackup({
        labels: mergedLabels,
        samples: mergedSamples,
        modelMeta: readModelMeta(),
        signTransitions: mergedTransitions,
      }),
    )
    const words = new Set([
      ...backup.labels.filter((label) => !isStarterLabel(label)),
      ...incoming.map((sample) => sample.label),
    ]).size
    return { words, samples: added.length }
  }

  const persistLabels = (next: string[]) => {
    labelsRef.current = next
    setLabels(next)
    saveLabels(next)
  }

  const setActiveLabel = (label: string) => {
    const trimmed = label.trim()
    if (!trimmed) return
    setActiveLabelState(trimmed)
  }

  const addLabel = (label: string) => {
    const trimmed = label.trim()
    if (!trimmed) return
    if (!labelsRef.current.includes(trimmed)) {
      persistLabels([...labelsRef.current, trimmed])
    }
    setActiveLabelState(trimmed)
  }

  const removeLabel = (label: string) => {
    if (isStarterLabel(label)) return
    const next = labelsRef.current.filter((item) => item !== label)
    persistLabels(next)
    setActiveLabelState((current) => (current === label ? (next[0] ?? 'Merhaba') : current))
  }

  const refreshKnnSoon = () => {
    window.setTimeout(() => refreshKnn(samplesRef.current, labelsRef.current), 0)
  }

  const deleteSamplesById = async (ids: string[]) => {
    if (ids.length === 0) return
    for (const id of ids) await deleteSample(id)
    const drop = new Set(ids)
    const next = samplesRef.current.filter((sample) => !drop.has(sample.id))
    samplesRef.current = next
    setSamples(next)
  }

  const maybeAutoLearn = async (label: string, frames: FrameObservation[]) => {
    if (autoSaveBusyRef.current || training) return
    const now = Date.now()
    const last = lastAutoSaveRef.current[label] ?? 0
    if (now - last < AUTO_SAMPLE_PER_LABEL_INTERVAL_MS) return
    if (frames.length === 0) return
    autoSaveBusyRef.current = true
    lastAutoSaveRef.current[label] = now
    try {
      const sample: SkeletonSample = {
        id: crypto.randomUUID(),
        label,
        kind: frames.length > 1 ? 'sequence' : 'static',
        createdAt: new Date().toISOString(),
        source: 'auto',
        frames: cloneFrames(frames),
        handednessSpace: 'subject',
      }
      await saveSample(sample)
      const withNew = [...samplesRef.current, sample]
      const overflow = autoSamplesOverCap(withNew, label).filter(isAutoSample)
      for (const old of overflow) await deleteSample(old.id)
      const drop = new Set(overflow.map((item) => item.id))
      const next = withNew.filter((item) => !drop.has(item.id))
      samplesRef.current = next
      setSamples(next)
      refreshKnnSoon()
    } catch {
      // Auto-learning is best-effort and must never break live recognition.
    } finally {
      autoSaveBusyRef.current = false
    }
  }

  const setSelfLearningEnabled = (enabled: boolean) => {
    saveSelfLearningEnabled(enabled)
    selfLearningRef.current = enabled
    setSelfLearningEnabledState(enabled)
  }

  const resetAutoLearning = async () => {
    const autoIds = samplesRef.current.filter(isAutoSample).map((sample) => sample.id)
    await deleteSamplesById(autoIds)
    clearTransitions()
    transitionsRef.current = {}
    setTransitions({})
    lastAutoSaveRef.current = {}
    refreshKnn(samplesRef.current, labelsRef.current)
  }

  const addSample = async (sample: SkeletonSample) => {
    const normalized = normalizeStoredSample(sample)
    await saveSample(normalized)
    const next = [...samplesRef.current, normalized]
    samplesRef.current = next
    setSamples(next)
    refreshKnn(next, labelsRef.current)
  }

  const removeSample = async (id: string) => {
    await deleteSample(id)
    const next = samplesRef.current.filter((sample) => sample.id !== id)
    samplesRef.current = next
    setSamples(next)
    refreshKnn(next, labelsRef.current)
  }

  const importSamples = async (nextLabels: string[], nextSamples: SkeletonSample[], replace: boolean) => {
    const mergedLabels = mergeStarterLabels([
      ...labelsRef.current,
      ...nextLabels,
      ...nextSamples.map((sample) => sample.label),
    ])
    const seen = new Set(replace ? [] : samplesRef.current.map((sample) => sample.id))
    const incoming = nextSamples.filter((sample) => {
      if (seen.has(sample.id)) return false
      seen.add(sample.id)
      return true
    }).map((sample) => normalizeStoredSample(sample))
    const mergedSamples = replace ? incoming : [...samplesRef.current, ...incoming]
    persistLabels(mergedLabels)
    await replaceSamples(mergedSamples)
    samplesRef.current = mergedSamples
    setSamples(mergedSamples)
    refreshKnn(mergedSamples, mergedLabels)
  }

  const clearSeedSamples = async () => {
    const next = samplesRef.current.filter((sample) => sample.source !== 'synthetic-seed')
    await replaceSamples(next)
    samplesRef.current = next
    setSamples(next)
    refreshKnn(next, labelsRef.current)
    setSeededNotice(false)
  }

  const updateSettings = (patch: Partial<AppSettings>) => {
    setSettings((current) => {
      const next = { ...current, ...patch }
      if (next.targetLang !== 'TR' && next.targetLang !== 'EN') next.targetLang = 'EN'
      saveSettings(next)
      classifierRef.current = { ...classifierRef.current, preferred: next.modelKind }
      return next
    })
  }

  const train = async (kind?: ModelKind) => {
    const modelKind = kind ?? settingsRef.current.modelKind
    setTraining(true)
    setTrainError(null)
    setLiveHistory([])
    try {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0))
      const bundle = await trainPipeline({
        samples: samplesRef.current,
        labels: labelsRef.current,
        multiplier: settingsRef.current.augmentMultiplier,
        modelKind,
        onEpoch: (entry) => setLiveHistory((current) => [...current, entry]),
      })
      disposeMlp(classifierRef.current.mlp)
      classifierRef.current = {
        knn: bundle.knn,
        mlp: bundle.mlp,
        preferred: bundle.mlp ? 'mlp' : 'knn',
      }
      if (bundle.mlp) {
        await saveMlp(bundle.mlp)
      }
      const storedMeta: StoredModelMeta = {
        ...bundle.metrics,
        labelCount: bundle.metrics.labels.length,
        augmentMultiplier: settingsRef.current.augmentMultiplier,
      }
      localStorage.setItem('engelsiz.modelMeta', JSON.stringify(storedMeta))
      setMetrics(bundle.metrics)
      setLiveHistory(bundle.metrics.history)
      updateSettings({ modelKind: bundle.mlp ? 'mlp' : 'knn' })
      return true
    } catch (error) {
      setTrainError(error instanceof Error ? error.message : 'Eğitim başarısız oldu.')
      return false
    } finally {
      setTraining(false)
    }
  }

  const captureFeedbackSample = (label: string): SkeletonSample | null => {
    const frames = cloneFrames(vision.windowRef.current)
    if (frames.length === 0) return null
    return {
      id: crypto.randomUUID(),
      label,
      kind: frames.length > 1 ? 'sequence' : 'static',
      createdAt: new Date().toISOString(),
      source: 'manual',
      frames,
      handednessSpace: 'subject',
    }
  }

  const markCorrect = async () => {
    if (!prediction.label) return
    const sample = captureFeedbackSample(prediction.label)
    if (sample) await addSample(sample)
    const next = { ...feedback, correct: feedback.correct + 1 }
    setFeedback(next)
    saveFeedbackStats(next)
  }

  const markWrong = async (correctLabel: string) => {
    const mispredicted = prediction.label
    const sample = captureFeedbackSample(correctLabel)
    if (!sample) return
    if (mispredicted) {
      // Layer 3: wipe recent auto-learned samples of the wrong label so drift is undone.
      const purge = recentAutoSamplesForLabel(samplesRef.current, mispredicted, 5).map((item) => item.id)
      await deleteSamplesById(purge)
    }
    if (!labelsRef.current.includes(correctLabel)) {
      persistLabels(mergeStarterLabels([...labelsRef.current, correctLabel]))
    }
    await addSample(sample)
    const next = { ...feedback, wrong: feedback.wrong + 1, retrains: feedback.retrains + 1 }
    setFeedback(next)
    saveFeedbackStats(next)
    await train(classifierRef.current.mlp ? 'mlp' : 'knn')
  }

  const toggleFavorite = (sourceText: string, translatedText?: string) => {
    const trimmed = sourceText.trim()
    if (!trimmed) return
    const targetLang = settingsRef.current.targetLang
    setFavorites((current) => {
      const existing = current.find((item) => item.sourceText === trimmed && item.targetLang === targetLang)
      const next = existing
        ? current.filter((item) => item.id !== existing.id)
        : [makeEntry(trimmed, targetLang, translatedText), ...current]
      saveFavorites(next)
      return next
    })
  }

  const removeFavorite = (id: string) => {
    setFavorites((current) => {
      const next = current.filter((item) => item.id !== id)
      saveFavorites(next)
      return next
    })
  }

  const removeHistory = (id: string) => {
    setHistory((current) => {
      const next = current.filter((item) => item.id !== id)
      saveHistory(next)
      return next
    })
  }

  const clearHistory = () => {
    setHistory([])
    saveHistory([])
  }

  const isFavorite = (sourceText: string) => {
    const trimmed = sourceText.trim()
    return favorites.some(
      (item) => item.sourceText === trimmed && item.targetLang === settings.targetLang,
    )
  }

  const openHomeSigning = (phrase?: string) => {
    setStudioFocus('top')
    setHomeHero('avatar')
    setTabState('home')
    if (phrase?.trim()) {
      setHomeSignRequest({ text: phrase.trim(), id: Date.now() })
    }
  }

  const setTab = (next: TabId) => {
    if (next === 'produce') {
      openHomeSigning()
      return
    }
    setStudioFocus('top')
    setTabState(next)
  }

  const openModeling = () => {
    setStudioFocus('model')
    setTabState('studio')
    setModelJump((current) => current + 1)
  }

  const value: AppStateValue = {
    tab,
    setTab,
    homeHero,
    setHomeHero,
    homeSignRequest,
    clearHomeSignRequest: () => setHomeSignRequest(null),
    openHomeSigning,
    studioFocus,
    modelJump,
    openModeling,
    labels,
    activeLabel,
    setActiveLabel,
    samples,
    settings,
    metrics,
    liveHistory,
    training,
    trainError,
    prediction,
    sentence,
    sentenceEnglish,
    sentenceSource,
    geminiState,
    geminiError,
    enhanceWithGeminiNow,
    signTokens,
    sentenceFinal,
    setSentence,
    clearSentence,
    feedback,
    seededNotice,
    vision,
    recordOverlay,
    setRecordOverlay,
    history,
    favorites,
    addLabel,
    removeLabel,
    addSample,
    removeSample,
    importSamples,
    clearSeedSamples,
    exportTrainingBackup,
    importTrainingBackup,
    backupRestoredNotice,
    dismissBackupRestoredNotice: () => setBackupRestoredNotice(null),
    updateSettings,
    train,
    markCorrect,
    markWrong,
    selfLearningEnabled,
    setSelfLearningEnabled,
    autoSampleCount: countAutoSamples(samples),
    transitionCount: countTransitions(transitions),
    resetAutoLearning,
    dismissSeedNotice: () => setSeededNotice(false),
    logTranslation,
    toggleFavorite,
    removeFavorite,
    removeHistory,
    clearHistory,
    isFavorite,
  }

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
}

export function useAppState(): AppStateValue {
  const value = useContext(AppStateContext)
  if (!value) throw new Error('Uygulama durumu bulunamadı')
  return value
}
