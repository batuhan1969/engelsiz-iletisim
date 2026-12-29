import { useMemo, useRef, useState } from 'react'
import { useAppState } from '../state/AppState'

export function SamplesPanel() {
  const { samples, removeSample, exportTrainingBackup, importTrainingBackup } = useAppState()
  const backupInputRef = useRef<HTMLInputElement | null>(null)
  const [backupMessage, setBackupMessage] = useState<string | null>(null)

  const onBackupFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const text = await file.text()
      const result = await importTrainingBackup(text)
      setBackupMessage(result.words + ' kelime ve ' + result.samples + ' örnek geri yüklendi.')
    } catch (error) {
      setBackupMessage(error instanceof Error ? error.message : 'Yedek geri yüklenemedi.')
    }
  }
  const [samplesOpen, setSamplesOpen] = useState(false)
  const [reviewId, setReviewId] = useState<string | null>(null)
  const uniqueWords = useMemo(() => new Set(samples.map((sample) => sample.label)).size, [samples])
  const review = samples.find((sample) => sample.id === reviewId) ?? null

  return (
    <section className="panel samples-panel">
      <div className="backup-bar">
        <div className="backup-bar-text">
          <p className="eyebrow">Eğitim yedeği</p>
          <p className="muted small">
            Kelimeler, örnekler, model bilgisi ve öğrenilen geçişler cihazda kalıcı saklanır ve otomatik
            yedeklenir. İsterseniz dosya olarak da yedekleyin.
          </p>
        </div>
        <div className="backup-bar-actions">
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              const backup = exportTrainingBackup()
              setBackupMessage(
                'Yedek indirildi: ' +
                  backup.labels.length +
                  ' kelime, ' +
                  backup.samples.length +
                  ' örnek.',
              )
            }}
          >
            Eğitimi Yedekle (.json)
          </button>
          <button type="button" className="btn ghost" onClick={() => backupInputRef.current?.click()}>
            Yedekten Geri Yükle (.json)
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              void onBackupFile(file)
            }}
          />
        </div>
        {backupMessage ? (
          <p className="backup-message" role="status">
            {backupMessage}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        className="samples-toggle"
        aria-expanded={samplesOpen}
        aria-controls="kayitli-ornekler"
        onClick={() => setSamplesOpen((open) => !open)}
      >
        <span className="samples-toggle-title">Kayıtlı Örnekler</span>
        <span className="badge">{samples.length} örnek</span>
        <span className="badge">{uniqueWords} kelime</span>
        <span className={`samples-chevron ${samplesOpen ? 'open' : ''}`} aria-hidden="true" />
      </button>
      <div
        id="kayitli-ornekler"
        className={`samples-collapse ${samplesOpen ? 'open' : ''}`}
        aria-hidden={!samplesOpen}
      >
        <div className="samples-collapse-inner" inert={!samplesOpen}>
          <ul className="sample-list">
            {samples
              .slice()
              .reverse()
              .slice(0, 40)
              .map((sample) => (
                <li key={sample.id}>
                  <button type="button" className="linkish" onClick={() => setReviewId(sample.id)}>
                    {sample.label} · {sample.kind === 'static' ? 'statik' : 'dizi'} · {sample.frames.length} kare
                  </button>
                  <span className="muted small">{sample.source}</span>
                  <button type="button" className="btn ghost" onClick={() => void removeSample(sample.id)}>
                    Sil
                  </button>
                </li>
              ))}
          </ul>
          {review ? (
            <p className="muted">
              İnceleme: {review.label} örneği {new Date(review.createdAt).toLocaleString('tr-TR')} tarihinde
              kaydedildi. İlk karede {review.frames[0]?.hands.length ?? 0} el var.
            </p>
          ) : null}
        </div>
      </div>
    </section>
  )
}
