import { useState } from 'react'
import {
  clearGeminiApiKey,
  isGeminiEnabled,
  loadGeminiApiKey,
  saveGeminiApiKey,
  setGeminiEnabled,
  testGeminiKey,
} from '../ai/geminiSentence'
import { TARGET_LANGS } from '../constants'
import { useAppState } from '../state/AppState'
import type { TargetLang } from '../types'
import { AccountPanel } from './AccountPanel'
import { loadAccount, roleLabel } from '../storage/account'
import { PaywallModal } from './PaywallModal'
import {
  activatePlan,
  effectiveStatus,
  formatRemaining,
  remainingMs,
  simulateExpired,
  simulateTrial,
  useSubscription,
} from '../storage/subscription'

function SubscriptionCard() {
  const subscription = useSubscription()
  const status = effectiveStatus(subscription)
  const [open, setOpen] = useState(false)
  const statusText =
    status === 'trial'
      ? '3 Günlük Ücretsiz Deneme · kalan ' + formatRemaining(remainingMs(subscription))
      : status === 'expired'
        ? 'Deneme süresi doldu'
        : status === 'bireysel'
          ? 'Bireysel Plan · $15 / ay'
          : 'Kurumsal Plan (B2B) · $250 / ay'

  return (
    <section className="panel subscription-card">
      <p className="eyebrow">Abonelik</p>
      <h2>Abonelik ve Plan</h2>
      <p className="muted">
        Durum: <strong>{statusText}</strong>
      </p>
      <p className="muted small">
        Deneme başlangıcı: {new Date(subscription.trialStartedAt).toLocaleString('tr-TR')}
        {subscription.licenseCode ? ' · Lisans kodu: ' + subscription.licenseCode : ''}
      </p>
      <button type="button" className="btn primary" onClick={() => setOpen(true)}>
        Planları Gör / Plan Seç
      </button>
      <details className="subscription-test">
        <summary>Test / Önizleme Kontrolleri</summary>
        <div className="toolbar-actions">
          <button type="button" className="btn ghost" onClick={() => simulateTrial()}>
            3 Günlük Deneme
          </button>
          <button type="button" className="btn ghost" onClick={() => simulateExpired()}>
            Deneme Süresi Doldu (Paywall)
          </button>
          <button type="button" className="btn ghost" onClick={() => activatePlan('bireysel')}>
            Bireysel ($15/ay)
          </button>
          <button type="button" className="btn ghost" onClick={() => activatePlan('kurumsal')}>
            Kurumsal ($250/ay)
          </button>
        </div>
      </details>
      {open ? <PaywallModal onClose={() => setOpen(false)} /> : null}
    </section>
  )
}

function GeminiSettingsCard() {
  const [enabled, setEnabled] = useState(() => isGeminiEnabled())
  const [apiKey, setApiKey] = useState(() => loadGeminiApiKey())
  const [draftKey, setDraftKey] = useState(() => loadGeminiApiKey())
  const [showKey, setShowKey] = useState(false)
  const [status, setStatus] = useState('')
  const [statusKind, setStatusKind] = useState<'ok' | 'error' | ''>('')
  const [testing, setTesting] = useState(false)

  const persistToggle = (next: boolean) => {
    setGeminiEnabled(next)
    setEnabled(next)
  }

  const saveKey = () => {
    const trimmed = draftKey.trim()
    if (!trimmed) {
      setStatusKind('error')
      setStatus('Kaydetmek için bir Gemini API anahtarı girin.')
      return
    }
    saveGeminiApiKey(trimmed)
    setApiKey(trimmed)
    setDraftKey(trimmed)
    setEnabled(true)
    setStatusKind('ok')
    setStatus('API anahtarı bu cihazda kaydedildi.')
  }

  const clearKey = () => {
    clearGeminiApiKey()
    setApiKey('')
    setDraftKey('')
    setEnabled(false)
    setShowKey(false)
    setStatusKind('ok')
    setStatus('Gemini API anahtarı bu cihazdan silindi.')
  }

  const testKey = async () => {
    setTesting(true)
    setStatus('')
    setStatusKind('')
    try {
      const tested = draftKey.trim() || apiKey
      const result = await testGeminiKey(tested, 'tr')
      setStatusKind(result.ok ? 'ok' : 'error')
      if (result.ok && tested && tested !== loadGeminiApiKey()) {
        // Testing an unsaved key: save it together with the model that worked.
        saveGeminiApiKey(tested, result.model)
        setApiKey(tested)
        setDraftKey(tested)
        setEnabled(true)
        setStatus(`${result.message} Anahtar kaydedildi.`)
      } else {
        if (result.ok && tested) saveGeminiApiKey(tested, result.model)
        setStatus(result.message)
      }
    } finally {
      setTesting(false)
    }
  }

  return (
    <section className="panel">
      <p className="eyebrow">Yapay zeka</p>
      <h2>Gemini Yapay Zeka (Akıcı Cümle Kurucu)</h2>
      <p className="muted">
        Tanınan TİD işaret dizisini Gemini ile daha doğal, dilbilgisi doğru bir cümleye dönüştürür.
        Anahtar yalnızca bu cihazda, tarayıcının <code>localStorage</code> alanında saklanır; kaynak
        koda yazılmaz ve sunucuya gönderilmez.
      </p>
      <label className="check gemini-toggle">
        <input
          type="checkbox"
          checked={enabled}
          disabled={!apiKey}
          onChange={(event) => persistToggle(event.target.checked)}
        />
        Gemini AI cümle iyileştirmeyi aç
      </label>
      <label className="gemini-key-label">
        Gemini API anahtarı
        <div className="gemini-key-row">
          <input
            type={showKey ? 'text' : 'password'}
            value={draftKey}
            autoComplete="off"
            spellCheck={false}
            placeholder="AIza…"
            onChange={(event) => setDraftKey(event.target.value)}
            aria-label="Gemini API anahtarı"
          />
          <button type="button" className="btn ghost" onClick={() => setShowKey((value) => !value)}>
            {showKey ? 'Gizle' : 'Göster'}
          </button>
        </div>
      </label>
      <div className="toolbar-actions">
        <button type="button" className="btn primary" onClick={saveKey}>
          Kaydet
        </button>
        <button type="button" className="btn ghost" onClick={() => void testKey()} disabled={testing}>
          {testing ? 'Test ediliyor…' : 'Bağlantıyı Test Et'}
        </button>
        <button type="button" className="btn danger" onClick={clearKey} disabled={!apiKey && !draftKey}>
          Temizle
        </button>
      </div>
      {status ? <p className={statusKind === 'error' ? 'error small' : 'muted small'}>{status}</p> : null}
      <p className="muted small">
        Ücretsiz anahtar için{' '}
        <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer">
          Google AI Studio
        </a>
        ’yu açın. Anahtar yoksa, Gemini kapalıysa, cihaz çevrimdışıysa veya istek başarısız olursa
        uygulama yerel kural tabanlı cümle kurucuya düşer.
      </p>
    </section>
  )
}


function SelfLearningCard() {
  const {
    selfLearningEnabled,
    setSelfLearningEnabled,
    autoSampleCount,
    transitionCount,
    resetAutoLearning,
  } = useAppState()
  const [notice, setNotice] = useState('')

  const reset = async () => {
    await resetAutoLearning()
    setNotice('Otomatik öğrenilen örnekler ve hamle geçişleri silindi. Elle kaydedilen örnekler korundu.')
  }

  return (
    <section className="panel self-learning-card">
      <p className="eyebrow">Kendi kendine öğrenme</p>
      <h2>Kendi Kendine Öğrenme (Otomatik Adaptasyon)</h2>
      <p className="muted">
        Canlı çeviride yüksek güvenle tanınan işaretler otomatik örnek olarak eklenir ve işaret
        geçişleri (önceki → sonraki) hatırlanır. Elle kaydettiğiniz örnekler asla silinmez.
      </p>
      <label className="check gemini-toggle">
        <input
          type="checkbox"
          checked={selfLearningEnabled}
          onChange={(event) => setSelfLearningEnabled(event.target.checked)}
        />
        Kendi kendine öğrenmeyi aç
      </label>
      <div className="self-learning-stats">
        <span>
          Otomatik öğrenilen örnek: <strong>{autoSampleCount}</strong>
        </span>
        <span>
          Öğrenilen hamle geçişi: <strong>{transitionCount}</strong>
        </span>
      </div>
      <button type="button" className="btn" onClick={() => void reset()}>
        Otomatik Öğrenilenleri Sıfırla
      </button>
      {notice ? <p className="muted small">{notice}</p> : null}
    </section>
  )
}

export function SettingsView() {
  const { settings, updateSettings, openHomeSigning } = useAppState()

  return (
    <div className="stack">
      <AccountPanel />
      {loadAccount().role === 'admin' ? (
        <section className="panel">
          <p className="eyebrow">Yönetim</p>
          <h2>Yönetim Paneli</h2>
          <p className="muted small">Ödeme kayıtları, kurumsal lisans kodları ve ödeme linkleri.</p>
          <button type="button" className="btn primary" onClick={() => window.dispatchEvent(new Event('engelsiz-open-admin'))}>
            Yönetim Paneli
          </button>
        </section>
      ) : null}
      <section className="panel">
        <p className="eyebrow">Hesap türü</p>
        <p className="muted">
          Giriş türü: <strong>{roleLabel(loadAccount().role)}</strong>
          {loadAccount().orgName ? ' · ' + loadAccount().orgName : ''}
        </p>
        <p className="muted small">Giriş türünü değiştirmek için Hesap bölümünden çıkış yapıp yeniden giriş yapın.</p>
      </section>
      <SubscriptionCard />
      <section className="panel">
        <h2>Ayarlar</h2>
        <div className="settings-grid">
          <label>
            Hedef dil
            <select
              value={settings.targetLang}
              onChange={(event) => updateSettings({ targetLang: event.target.value as TargetLang })}
            >
              {TARGET_LANGS.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.id === 'EN' ? 'EN · English' : 'TR · Türkçe'}
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={settings.autoSpeak}
              onChange={(event) => updateSettings({ autoSpeak: event.target.checked })}
            />
            Yeni işarette seslendir
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={settings.showSkeleton}
              onChange={(event) => updateSettings({ showSkeleton: event.target.checked })}
            />
            Kamera iskelet katmanı
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={settings.liveRecognition}
              onChange={(event) => updateSettings({ liveRecognition: event.target.checked })}
            />
            Canlı tanıma
          </label>
        </div>
        <p className="muted small">
          Kaynak dil Türk İşaret Dili / Türkçe metindir. Hedef EN seçildiğinde çeviri ve seslendirme
          İngilizce (`en-US`) olur; TR seçildiğinde Türkçe metin ve `tr-TR` sesi kullanılır.
        </p>
      </section>
      <GeminiSettingsCard />
      <SelfLearningCard />
      <section className="panel">
        <p className="eyebrow">Faz 2</p>
        <h2>İşaret Üret</h2>
        <p className="muted">
          Konuşma veya yazılan cümle Anasayfa’daki 3D avatar üzerinde işaretlenir. Stüdyo kayıtları
          eşleşen işaretlerde doğrudan kullanılır.
        </p>
        <button type="button" className="btn primary" onClick={() => openHomeSigning()}>
          Anasayfada işaret üret
        </button>
      </section>
    </div>
  )
}
