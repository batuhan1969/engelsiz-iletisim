import { useEffect, useMemo, useRef, useState } from 'react'
import { beepRecordStart, beepSaved, beepTick, unlockAudio } from '../audio/beeps'
import { isStarterLabel } from '../data/tidStarter'
import { countRecordedByLabel } from '../ml/dataset'
import { useAppState } from '../state/AppState'
import type { SampleKind, SkeletonSample } from '../types'
import { LabelCatalog } from './LabelCatalog'

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

export function DataStudio() {
  const {
    labels,
    activeLabel,
    setActiveLabel,
    samples,
    addLabel,
    removeLabel,
    addSample,
    vision,
    setRecordOverlay,
  } = useAppState()
  const [newLabel, setNewLabel] = useState('')
  const [kind, setKind] = useState<SampleKind>('sequence')
  const [recording, setRecording] = useState(false)
  const [countdownEnabled, setCountdownEnabled] = useState(true)
  const [continuous, setContinuous] = useState(false)
  const [sounds, setSounds] = useState(true)
  const [progress, setProgress] = useState(0)
  const [message, setMessage] = useState(
    'Eller serbest kayıt için 3 sn geri sayımı başlatın. Boşluk tuşu kaydı başlatır veya durdurur.',
  )

  const abortRef = useRef(false)
  const runningRef = useRef(false)
  const selectedRef = useRef(activeLabel)
  const kindRef = useRef(kind)
  const continuousRef = useRef(continuous)
  const countdownRef = useRef(countdownEnabled)
  const soundsRef = useRef(sounds)
  const visionRef = useRef(vision)
  selectedRef.current = activeLabel
  kindRef.current = kind
  continuousRef.current = continuous
  countdownRef.current = countdownEnabled
  soundsRef.current = sounds
  visionRef.current = vision

  const counts = useMemo(() => countRecordedByLabel(samples), [samples])
  useEffect(() => {
    return () => {
      abortRef.current = true
      setRecordOverlay(null)
    }
  }, [setRecordOverlay])

  const play = (fn: () => void) => {
    if (soundsRef.current) fn()
  }

  const waitOrAbort = async (ms: number) => {
    const step = 50
    let elapsed = 0
    while (elapsed < ms) {
      if (abortRef.current) return false
      await wait(Math.min(step, ms - elapsed))
      elapsed += step
    }
    return !abortRef.current
  }

  const captureFrames = async (sampleKind: SampleKind) => {
    if (sampleKind === 'static') {
      const frame = visionRef.current.latestFrameRef.current
      return frame ? [structuredClone(frame)] : []
    }

    const frames = []
    const total = 16
    for (let i = 0; i < total; i += 1) {
      if (abortRef.current) break
      const frame = visionRef.current.latestFrameRef.current
      if (frame) frames.push(structuredClone(frame))
      setProgress((i + 1) / total)
      const continued = await waitOrAbort(90)
      if (!continued) break
    }
    return frames
  }

  const saveCapturedSample = async () => {
    const label = selectedRef.current
    const sampleKind = kindRef.current
    if (!label) {
      setMessage('Önce bir etiket seçin.')
      return false
    }

    setRecordOverlay('KAYIT!')
    play(beepRecordStart)
    const frames = await captureFrames(sampleKind)
    if (abortRef.current) return false
    if (frames.length === 0) {
      setMessage('Kayıt için iskelet karesi alınamadı.')
      return false
    }

    const sample: SkeletonSample = {
      id: crypto.randomUUID(),
      label,
      kind: sampleKind,
      createdAt: new Date().toISOString(),
      source: visionRef.current.status.mode === 'demo' ? 'demo' : 'camera',
      frames,
      handednessSpace: 'subject',
    }
    await addSample(sample)
    play(beepSaved)
    setMessage(`${label} için ${sampleKind === 'static' ? 'statik' : 'dizi'} örnek kaydedildi.`)
    setProgress(0)
    return true
  }

  const stopRecording = () => {
    abortRef.current = true
    runningRef.current = false
    setRecording(false)
    setProgress(0)
    setRecordOverlay(null)
    setMessage('Kayıt durduruldu.')
  }

  const runSession = async (useCountdown: boolean) => {
    if (runningRef.current) return
    if (!selectedRef.current) {
      setMessage('Önce bir etiket seçin.')
      return
    }

    await unlockAudio()
    abortRef.current = false
    runningRef.current = true
    setRecording(true)

    try {
      do {
        if (useCountdown) {
          for (const value of ['3', '2', '1']) {
            setRecordOverlay(value)
            play(beepTick)
            const continued = await waitOrAbort(1000)
            if (!continued) return
          }
        }
        const saved = await saveCapturedSample()
        if (!saved || abortRef.current) return
        if (!continuousRef.current) return
        setRecordOverlay(null)
        const continued = await waitOrAbort(700)
        if (!continued) return
      } while (continuousRef.current && !abortRef.current)
    } finally {
      runningRef.current = false
      setRecording(false)
      setProgress(0)
      setRecordOverlay(null)
    }
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return
      if (event.code === 'Space') {
        event.preventDefault()
        if (runningRef.current) stopRecording()
        else void runSession(countdownRef.current)
      }
      if (event.key === 'Escape' && runningRef.current) {
        event.preventDefault()
        stopRecording()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="stack">
      <section className="panel">
        <p className="eyebrow">Kamera</p>
        <h2>Yeni İşaret Öğret</h2>
        <p className="muted">
          İşareti seçin, kamerada gösterin ve kaydedin. Video ile öğretmek için aşağıdaki Video
          bölümünü kullanın.
        </p>
        <div className="toolbar-actions">
          <button
            type="button"
            className="btn ghost"
            onClick={() => document.getElementById('videodan-ogret')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          >
            Video ile öğret
          </button>
        </div>

        <LabelCatalog
          labels={labels}
          counts={counts}
          selected={activeLabel}
          onSelect={setActiveLabel}
          heading="50 kelimelik TİD şablonu"
        />

        <div className="inline-form">
          <input
            value={newLabel}
            onChange={(event) => setNewLabel(event.target.value)}
            placeholder="Yeni etiket, örn. Lütfen"
            aria-label="Yeni işaret etiketi"
          />
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              addLabel(newLabel)
              setNewLabel('')
            }}
          >
            Yeni Etiket Ekle
          </button>
          <button
            type="button"
            className="btn ghost"
            disabled={isStarterLabel(activeLabel)}
            onClick={() => removeLabel(activeLabel)}
          >
            Seçili etiketi sil
          </button>
        </div>

        <div className="toolbar-actions">
          <button
            type="button"
            className={`btn ${kind === 'static' ? 'primary' : 'ghost'}`}
            onClick={() => setKind('static')}
            disabled={recording}
          >
            Statik poz
          </button>
          <button
            type="button"
            className={`btn ${kind === 'sequence' ? 'primary' : 'ghost'}`}
            onClick={() => setKind('sequence')}
            disabled={recording}
          >
            Hareket dizisi
          </button>
        </div>

        <div className="toolbar-actions record-controls">
          <button
            type="button"
            className="btn accent"
            onClick={() => void runSession(true)}
            disabled={recording}
          >
            3 sn Geri Sayımlı Kaydet
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={() => void runSession(false)}
            disabled={recording}
          >
            Anında kaydet
          </button>
          <button type="button" className="btn danger" onClick={stopRecording} disabled={!recording}>
            Durdur
          </button>
        </div>

        <div className="toggle-row">
          <label className="check">
            <input
              type="checkbox"
              checked={countdownEnabled}
              onChange={(event) => setCountdownEnabled(event.target.checked)}
            />
            3 sn Geri Sayım
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={continuous}
              onChange={(event) => setContinuous(event.target.checked)}
            />
            Peş Peşe Otomatik Kayıt
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={sounds}
              onChange={(event) => setSounds(event.target.checked)}
            />
            Sesli uyarı
          </label>
        </div>

        <div className="progress" aria-hidden={progress === 0}>
          <div style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
        <p className="muted">{message}</p>
      </section>
    </div>
  )
}
