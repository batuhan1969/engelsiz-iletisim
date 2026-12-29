import { useEffect, useMemo, useState } from 'react'
import { TARGET_LANGS } from '../constants'
import { buildTidSentence, canonicalSign, displaySign, sentenceForTarget } from '../sign/tidSentenceBuilder'
import { canUseGemini } from '../ai/geminiSentence'
import { speakText, stopSpeaking } from '../speech/tts'
import { useAppState } from '../state/AppState'
import type { TargetLang } from '../types'
import { Waveform } from './Waveform'

export function LiveTranslate({ showDetails = true }: { showDetails?: boolean }) {
  const {
    prediction,
    labels,
    markCorrect,
    markWrong,
    training,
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
    settings,
    updateSettings,
    metrics,
    toggleFavorite,
    isFavorite,
    logTranslation,
    vision,
  } = useAppState()
  const [wrongOpen, setWrongOpen] = useState(false)
  const [correctLabel, setCorrectLabel] = useState(labels[0] ?? 'Merhaba')
  const [editing, setEditing] = useState(false)

  const handsDetected = vision.status.hands > 0 && vision.status.handLandmarks > 0
  const built = useMemo(() => buildTidSentence(signTokens), [signTokens])
  const turkish = sentence.trim() || built.turkish
  const english = sentenceEnglish.trim() || built.english
  const translated = settings.targetLang === 'EN' ? english : turkish
  const sourceText = turkish
  const starred = isFavorite(sourceText)

  useEffect(() => {
    if (!labels.includes(correctLabel)) setCorrectLabel(labels[0] ?? 'Merhaba')
  }, [labels, correctLabel])

  const speakCurrent = () => {
    const spoken = sentenceForTarget({ tokens: signTokens, turkish, english }, settings.targetLang)
    if (!spoken.trim()) return
    logTranslation(turkish, spoken)
    speakText(spoken, settings.targetLang)
  }

  return (
    <div className="home-stack">
      {showDetails ? <Waveform live={settings.liveRecognition} intensity={prediction.confidence} /> : null}

      <button
        type="button"
        className={`live-pill ${settings.liveRecognition ? 'on' : ''}`}
        onClick={() => updateSettings({ liveRecognition: !settings.liveRecognition })}
        aria-pressed={settings.liveRecognition}
      >
        <span className="live-dot" />
        {settings.liveRecognition ? 'Canlı Çeviri' : 'Çeviri duraklatıldı'}
      </button>

      <section className="translate-card" aria-live="polite">
        <div className="translate-col">
          <p className="col-label">İşaret Dili</p>
          <div className="col-head">
            <strong className="sign-now sentence-main">
              {handsDetected && prediction.stable && prediction.label
                ? displaySign(prediction.label)
                : 'İşaret bekleniyor...'}
            </strong>
            <button
              type="button"
              className={`icon-btn ${starred ? 'starred' : ''}`}
              onClick={() => toggleFavorite(sourceText, translated)}
              disabled={!sourceText}
              aria-label={starred ? 'Favorilerden çıkar' : 'Favorilere ekle'}
            >
              {starred ? '★' : '☆'}
            </button>
          </div>
          {signTokens.length > 0 ? (
            <div className="sign-token-block">
              {showDetails ? (
                <p className="muted small">Algılanan işaretler: {signTokens.map(canonicalSign).join(' · ')}</p>
              ) : null}
              <div className="sign-token-row" role="list">
                {signTokens.map((token, index) => (
                  <span key={`${token}-${index}`} className="sign-token" role="listitem">
                    {canonicalSign(token)}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <p className="sentence-line">İşaretler geldikçe cümle burada kurulur.</p>
          )}
          <div className="feedback-row">
            <button
              type="button"
              className="btn primary"
              onClick={() => void markCorrect()}
              disabled={!prediction.stable || !prediction.label || training}
            >
              Doğru
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={() => setWrongOpen((open) => !open)}
              disabled={!prediction.stable || !prediction.label || training}
            >
              Yanlış
            </button>
            <button type="button" className="btn ghost" onClick={() => setEditing((value) => !value)}>
              {editing ? 'Bitir' : 'Düzenle'}
            </button>
            <button type="button" className="btn ghost" onClick={clearSentence}>
              Yeni Cümle / Temizle
            </button>
          </div>
          {editing ? (
            <textarea
              value={sentence}
              onChange={(event) => setSentence(event.target.value)}
              rows={2}
              aria-label="Türkçe çeviri metni"
            />
          ) : null}
          {wrongOpen ? (
            <div className="feedback-fix">
              <label>
                Doğru işaret
                <select value={correctLabel} onChange={(event) => setCorrectLabel(event.target.value)}>
                  {labels.map((label) => (
                    <option key={label} value={label}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="btn primary"
                disabled={training}
                onClick={() => {
                  void markWrong(correctLabel).then(() => setWrongOpen(false))
                }}
              >
                {training ? 'Yeniden eğitiliyor…' : 'Kaydet ve yeniden eğit'}
              </button>
            </div>
          ) : null}
          {showDetails ? (
            <p className="muted small">
              Güven: {(prediction.confidence * 100).toFixed(0)}% · {prediction.stable ? 'Kararlı' : 'Yumuşatılıyor'} ·{' '}
              {metrics ? (metrics.kind === 'mlp' ? 'Sinir ağı' : 'k-NN') : 'k-NN'}
              {sentenceFinal ? ' · Cümle tamamlandı' : ''}
            </p>
          ) : sentenceFinal ? (
            <p className="muted small">Cümle tamamlandı</p>
          ) : null}
        </div>

        <div className="translate-arrow" aria-hidden="true">
          →
        </div>

        <div className="translate-col">
          <p className="col-label">Çeviri</p>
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
          {turkish && english && turkish !== english ? (
            <p className="sentence-line">{settings.targetLang === 'EN' ? turkish : english}</p>
          ) : null}
          {translated ? (
            <p className="muted small sentence-source">
              {geminiState === 'loading'
                ? 'Gemini AI cümleyi kuruyor…'
                : sentenceSource === 'gemini'
                  ? 'Gemini AI ile akıcı cümle'
                  : geminiState === 'error' && geminiError
                    ? `Yerel cümle kuralları · Gemini: ${geminiError}`
                    : 'Yerel cümle kuralları'}
            </p>
          ) : null}
          {showDetails ? (
            <p className="muted small">
              Hedef dil: {settings.targetLang === 'EN' ? 'English' : 'Türkçe'} ·{' '}
              {settings.targetLang === 'EN' ? 'en-US' : 'tr-TR'}
            </p>
          ) : null}
          <div className="sentence-actions">
            <button type="button" className="btn primary" onClick={speakCurrent} disabled={!translated.trim()}>
              Cümleyi Sesli Oku
            </button>
            {canUseGemini() && translated.trim() ? (
              <button
                type="button"
                className="btn gemini-enhance-btn"
                onClick={enhanceWithGeminiNow}
                disabled={geminiState === 'loading'}
              >
                Gemini ile İyileştir
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {showDetails ? (
      <div className="control-dock">
        <label className="lang-pill">
          <span className="sr-only">Kaynak dil</span>
          <select value="TR" aria-label="Kaynak dil, Türk İşaret Dili" onChange={() => undefined}>
            <option value="TR">TR</option>
          </select>
          <small>TİD</small>
        </label>

        <button
          type="button"
          className="mic-btn"
          onClick={speakCurrent}
          disabled={!translated.trim()}
          aria-label="Sesli oku"
        >
          <span>Ses</span>
        </button>

        <label className="lang-pill">
          <span className="sr-only">Hedef dil</span>
          <select
            value={settings.targetLang}
            aria-label="Hedef dil"
            onChange={(event) => updateSettings({ targetLang: event.target.value as TargetLang })}
          >
            {TARGET_LANGS.map((lang) => (
              <option key={lang.id} value={lang.id}>
                {lang.label}
              </option>
            ))}
          </select>
          <small>{settings.targetLang === 'EN' ? 'English' : 'Türkçe'}</small>
        </label>
      </div>
      ) : null}

      <div className="toolbar-actions speak-row">
        <button type="button" className="btn ghost" onClick={stopSpeaking}>
          Sesi durdur
        </button>
      </div>
    </div>
  )
}
