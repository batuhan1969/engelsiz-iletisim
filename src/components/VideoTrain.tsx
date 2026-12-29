import { useMemo, useRef, useState } from 'react'
import { matchStarterLabel } from '../data/tidStarter'
import { countRecordedByLabel } from '../ml/dataset'
import { isVideoFile, labelFromFilename } from '../ml/videoLabel'
import { useAppState } from '../state/AppState'
import type { SkeletonSample } from '../types'
import { extractVideoLandmarks } from '../vision/videoExtract'
import { LabelCatalog } from './LabelCatalog'

type JobStatus = 'ready' | 'working' | 'done' | 'error'

type VideoJob = {
  id: string
  file: File
  label: string
  start: string
  end: string
  status: JobStatus
  progress: number
  detail: string
}

function parseSeconds(value: string): number | undefined {
  const trimmed = value.trim()
  if (!trimmed) return undefined
  const parsed = Number(trimmed.replace(',', '.'))
  return Number.isFinite(parsed) ? parsed : undefined
}

export function VideoTrain() {
  const { labels, activeLabel, setActiveLabel, samples, addLabel, addSample, train, training } =
    useAppState()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [jobs, setJobs] = useState<VideoJob[]>([])
  const [autoTrain, setAutoTrain] = useState(true)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [focusedJob, setFocusedJob] = useState<string | null>(null)
  const [message, setMessage] = useState(
    'Videolar tarayıcıda işlenir. Sunucuya yüklenmez; yalnızca el iskeleti kaydedilir.',
  )
  const counts = useMemo(() => countRecordedByLabel(samples), [samples])

  const updateJob = (id: string, patch: Partial<VideoJob>) => {
    setJobs((current) => current.map((job) => (job.id === id ? { ...job, ...patch } : job)))
  }

  const addFiles = (files: FileList | File[]) => {
    const videos = [...files].filter(isVideoFile)
    if (videos.length === 0) {
      setMessage('Yalnızca .mp4, .webm veya .mov videoları eklenebilir.')
      return
    }
    const nextJobs = videos.map((file) => {
      const suggested = labelFromFilename(file.name)
      const matched = matchStarterLabel(suggested)
      return {
        id: crypto.randomUUID(),
        file,
        label: matched ?? (activeLabel || suggested),
        start: '',
        end: '',
        status: 'ready' as const,
        progress: 0,
        detail: matched
          ? `Dosya adından önerildi: ${matched}`
          : `Seçili kelime kullanıldı: ${activeLabel || suggested}`,
      }
    })
    setJobs((current) => [...current, ...nextJobs])
    setFocusedJob(nextJobs[0]?.id ?? null)
    setMessage(`${videos.length} video eklendi. Etiketleri gerekirse düzeltin.`)
  }

  const processJobs = async () => {
    if (busy) return
    const pending = jobs.filter((job) => job.status === 'ready' || job.status === 'error')
    if (pending.length === 0) {
      setMessage('İşlenecek video yok.')
      return
    }

    setBusy(true)
    let saved = 0
    for (const job of pending) {
      const label = job.label.trim()
      if (!label) {
        updateJob(job.id, { status: 'error', detail: 'Etiket boş olamaz.' })
        continue
      }
      updateJob(job.id, {
        status: 'working',
        progress: 0,
        detail: `${job.file.name} — model yükleniyor`,
      })
      try {
        const extracted = await extractVideoLandmarks(job.file, {
          startSec: parseSeconds(job.start),
          endSec: parseSeconds(job.end),
          onProgress: (progress) => {
            updateJob(job.id, {
              progress: progress.processed / progress.total,
              detail: `${job.file.name} — ${progress.processed}/${progress.total} kare işlendi, ${
                progress.handsDetected ? 'el algılandı' : 'el aranıyor'
              }`,
            })
          },
        })
        const sample: SkeletonSample = {
          id: crypto.randomUUID(),
          label,
          kind: extracted.frames.length > 1 ? 'sequence' : 'static',
          createdAt: new Date().toISOString(),
          source: 'video',
          frames: extracted.frames,
          handednessSpace: 'subject',
        }
        addLabel(label)
        await addSample(sample)
        saved += 1
        updateJob(job.id, {
          status: 'done',
          progress: 1,
          detail: `${job.file.name} — ${extracted.frames.length} kare kaydedildi, ${extracted.handFrames} karede el var`,
        })
      } catch (error) {
        updateJob(job.id, {
          status: 'error',
          detail: error instanceof Error ? error.message : 'Video işlenemedi.',
        })
      }
    }

    if (saved > 0 && autoTrain) {
      setMessage(`${saved} video örneği kaydedildi. Model eğitiliyor…`)
      await train()
      setMessage(`${saved} video örneği kaydedildi ve model güncellendi.`)
    } else if (saved > 0) {
      setMessage(`${saved} video örneği kaydedildi. Modeli Eğit ile eğitebilirsiniz.`)
    } else {
      setMessage('Hiçbir video kaydedilemedi. Hata satırlarını kontrol edin.')
    }
    setBusy(false)
  }

  return (
    <section className="panel video-train" id="videodan-ogret">
      <p className="eyebrow">Videodan TİD eğitimi</p>
      <h2>Videodan Öğret / Video Yükle</h2>
      <p className="muted">
        İşaret videolarını bırakın. Etiket dosya adından önerilir. Kareler tarayıcıda MediaPipe ile
        çıkarılır ve Stüdyo veri setine yazılır; avatar bu kayıtları Anasayfa’da oynatabilir.
      </p>

      <LabelCatalog
        labels={labels}
        counts={counts}
        selected={activeLabel}
        onSelect={setActiveLabel}
        heading="50 kelimelik TİD şablonu"
      />
      <p className="muted small">
        Bir kelimeye dokunun; dosya adı eşleşmezse yeni videolar bu etiketi alır. Yüklenen videonun
        etiketini açılır menüden değiştirebilirsiniz.
      </p>

      <div
        className={dragging ? 'video-drop dragging' : 'video-drop'}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          addFiles(event.dataTransfer.files)
        }}
      >
        <p>Videoları buraya sürükleyin veya seçin</p>
        <button type="button" className="btn primary" onClick={() => inputRef.current?.click()}>
          Video Yükle
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
          multiple
          hidden
          onChange={(event) => {
            if (event.target.files) addFiles(event.target.files)
            event.target.value = ''
          }}
        />
      </div>

      {jobs.length > 0 ? (
        <ul className="video-job-list">
          {jobs.map((job) => (
            <li key={job.id} className={focusedJob === job.id ? 'video-job focused' : 'video-job'}>
              <div className="video-job-head">
                <button
                  type="button"
                  className="linkish"
                  onClick={() => setFocusedJob(job.id)}
                >
                  {job.file.name}
                </button>
                <button
                  type="button"
                  className="btn ghost"
                  disabled={busy}
                  onClick={() => setJobs((current) => current.filter((item) => item.id !== job.id))}
                >
                  Kaldır
                </button>
              </div>
              <label>
                Şablon kelimesi
                <select
                  value={labels.includes(job.label) ? job.label : ''}
                  disabled={busy || job.status === 'done'}
                  onFocus={() => setFocusedJob(job.id)}
                  onChange={(event) => {
                    const label = event.target.value
                    if (!label) return
                    updateJob(job.id, { label, detail: `Seçilen kelime: ${label}` })
                    setActiveLabel(label)
                    setFocusedJob(job.id)
                  }}
                >
                  <option value="">Özel etiket</option>
                  {labels.map((label) => (
                    <option key={label} value={label}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Etiket
                <input
                  value={job.label}
                  disabled={busy || job.status === 'done'}
                  onFocus={() => setFocusedJob(job.id)}
                  onChange={(event) => updateJob(job.id, { label: event.target.value })}
                />
              </label>
              <div className="video-trim">
                <label>
                  Başlangıç (sn)
                  <input
                    inputMode="decimal"
                    placeholder="0"
                    value={job.start}
                    disabled={busy || job.status === 'done'}
                    onChange={(event) => updateJob(job.id, { start: event.target.value })}
                  />
                </label>
                <label>
                  Bitiş (sn)
                  <input
                    inputMode="decimal"
                    placeholder="tümü"
                    value={job.end}
                    disabled={busy || job.status === 'done'}
                    onChange={(event) => updateJob(job.id, { end: event.target.value })}
                  />
                </label>
              </div>
              <div className="score-track" aria-hidden="true">
                <div className="score-fill" style={{ width: `${Math.round(job.progress * 100)}%` }} />
              </div>
              <p className={job.status === 'error' ? 'error small' : 'muted small'}>{job.detail}</p>
            </li>
          ))}
        </ul>
      ) : null}

      <label className="video-auto">
        <input
          type="checkbox"
          checked={autoTrain}
          disabled={busy}
          onChange={(event) => setAutoTrain(event.target.checked)}
        />
        Yükle ve Modeli Otomatik Eğit
      </label>

      <div className="toolbar-actions">
        <button
          type="button"
          className="btn primary"
          disabled={busy || training || jobs.length === 0}
          onClick={() => void processJobs()}
        >
          {busy ? 'Videolar işleniyor…' : 'Videoları işle'}
        </button>
      </div>
      <p className="muted small" role="status">
        {message}
      </p>
    </section>
  )
}
