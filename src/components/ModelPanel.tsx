import { useEffect, useState } from 'react'
import { buildDatasetFile, countByLabel, downloadDataset, parseDatasetFile } from '../ml/dataset'
import { loadTensorflow } from '../ml/neural'
import { useAppState } from '../state/AppState'
import type { AugmentMultiplier, ModelKind } from '../types'

export function ModelPanel() {
  const {
    labels,
    samples,
    settings,
    updateSettings,
    train,
    training,
    trainError,
    metrics,
    liveHistory,
    feedback,
    importSamples,
    studioFocus,
  } = useAppState()
  const counts = countByLabel(samples)
  const history = liveHistory.length > 0 ? liveHistory : (metrics?.history ?? [])
  const [importMessage, setImportMessage] = useState('')
  const [advancedOpen, setAdvancedOpen] = useState(false)

  useEffect(() => {
    void loadTensorflow()
  }, [])

  const onImport = async (file: File | undefined) => {
    if (!file) return
    try {
      const parsed = parseDatasetFile(JSON.parse(await file.text()) as unknown)
      await importSamples(parsed.labels, parsed.samples, false)
      setImportMessage(`${parsed.samples.length} örnek içe aktarıldı.`)
    } catch (error) {
      setImportMessage(error instanceof Error ? error.message : 'İçe aktarma başarısız.')
    }
  }

  return (
    <div
      id="model-egitimi"
      className={studioFocus === 'model' ? 'stack model-anchor highlight' : 'stack model-anchor'}
    >
      <section className="panel">
        <p className="eyebrow">Eğitim</p>
        <h2>Modeli Eğit</h2>
        <p className="muted">
          Kaydettiğiniz örneklerle modeli eğitin. Teknik model, çoğaltma, eşik ve JSON işlemleri
          Gelişmiş Ayarlar içindedir.
        </p>
        <button type="button" className="btn primary" onClick={() => void train()} disabled={training}>
          {training ? 'Eğitiliyor…' : 'Modeli Eğit'}
        </button>
        {trainError ? <p className="error">{trainError}</p> : null}
        {metrics ? (
          <p className="muted small">
            Son eğitim: {metrics.sampleCount} örnek · doğrulama {(metrics.valAccuracy * 100).toFixed(0)}%
          </p>
        ) : null}
      </section>

      <section className="panel samples-panel">
        <button
          type="button"
          className="samples-toggle"
          aria-expanded={advancedOpen}
          aria-controls="gelismis-ayarlar"
          onClick={() => setAdvancedOpen((open) => !open)}
        >
          <span className="samples-toggle-title">Gelişmiş Ayarlar</span>
          <span className={`samples-chevron ${advancedOpen ? 'open' : ''}`} aria-hidden="true" />
        </button>
        <div
          id="gelismis-ayarlar"
          className={`samples-collapse ${advancedOpen ? 'open' : ''}`}
          aria-hidden={!advancedOpen}
        >
          <div className="samples-collapse-inner" inert={!advancedOpen}>
            <div className="toolbar-actions samples-tools">
              <button
                type="button"
                className="btn ghost"
                onClick={() => downloadDataset(buildDatasetFile(labels, samples))}
              >
                JSON dışa aktar
              </button>
              <label className="btn ghost file-btn">
                JSON içe aktar
                <input
                  type="file"
                  accept="application/json"
                  onChange={(event) => void onImport(event.target.files?.[0])}
                />
              </label>
            </div>
            {importMessage ? <p className="muted small">{importMessage}</p> : null}

            <div className="settings-grid">
              <label>
                Model
                <select
                  value={settings.modelKind}
                  onChange={(event) => updateSettings({ modelKind: event.target.value as ModelKind })}
                >
                  <option value="mlp">Sinir ağı (MLP)</option>
                  <option value="knn">Ağırlıklı k-NN</option>
                </select>
              </label>
              <label>
                Sentetik veri çoğaltma
                <select
                  value={settings.augmentMultiplier}
                  onChange={(event) =>
                    updateSettings({ augmentMultiplier: Number(event.target.value) as AugmentMultiplier })
                  }
                >
                  <option value={1}>Kapalı (1x)</option>
                  <option value={5}>5x</option>
                  <option value={10}>10x</option>
                </select>
              </label>
              <label>
                Güven eşiği
                <input
                  type="range"
                  min={0.3}
                  max={0.9}
                  step={0.05}
                  value={settings.confidenceThreshold}
                  onChange={(event) => updateSettings({ confidenceThreshold: Number(event.target.value) })}
                />
                <span>{settings.confidenceThreshold.toFixed(2)}</span>
              </label>
            </div>

            <p className="muted">
              Çoğaltma; ölçek, döndürme, öteleme, Gauss eklem gürültüsü ve yatay ayna kopyası uygular.
              Ayna kopyası sağ elle kaydedilen işareti sol elle de öğretir. Çoğaltılmış örnekler
              yalnızca eğitimde kullanılır, kayıtlı veri setini şişirmez.
            </p>

            <h3>Eğitim ölçümleri</h3>
            {metrics ? (
              <ul className="metric-list">
                <li>Gerçek örnek: {metrics.sampleCount}</li>
                <li>Çoğaltma sonrası: {metrics.augmentedCount}</li>
                <li>Eğitim doğruluğu: {(metrics.trainAccuracy * 100).toFixed(1)}%</li>
                <li>Doğrulama doğruluğu: {(metrics.valAccuracy * 100).toFixed(1)}%</li>
                <li>Son kayıp: {metrics.finalLoss.toFixed(4)}</li>
              </ul>
            ) : (
              <p className="muted">
                {training
                  ? 'Eğitim sürüyor; dönem ölçümleri aşağıda güncellenir.'
                  : 'Henüz eğitim çalıştırılmadı. k-NN örneklerden anlık kurulur.'}
              </p>
            )}
            <div className="history">
              {history.map((entry) => (
                <div key={entry.epoch} className="history-row">
                  <span>E{entry.epoch}</span>
                  <div className="score-track">
                    <div className="score-fill" style={{ width: `${Math.round(entry.accuracy * 100)}%` }} />
                  </div>
                  <span>{(entry.accuracy * 100).toFixed(0)}%</span>
                  <span className="muted">kayıp {entry.loss.toFixed(3)}</span>
                </div>
              ))}
            </div>

            <h3>Öğrenme döngüsü</h3>
            <p className="muted">
              Model, doğru/yanlış geri bildirimiyle veri setini büyütür ve yeniden eğitilir.
            </p>
            <ul className="metric-list">
              <li>Doğru işaretlenen: {feedback.correct}</li>
              <li>Yanlış düzeltilen: {feedback.wrong}</li>
              <li>Geri bildirimle yeniden eğitim: {feedback.retrains}</li>
            </ul>
            <div className="chip-row">
              {Object.entries(counts).map(([label, count]) => (
                <span key={label} className="chip">
                  {label}
                  <span>{count}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
