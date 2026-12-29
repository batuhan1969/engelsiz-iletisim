import { useEffect, useRef, useState } from 'react'
import { LoginGate } from './components/LoginGate'
import { IntroReveal } from './components/IntroReveal'
import { PROFILE_CHANGED_EVENT, loadProfile } from './storage/profile'
import { BottomNav } from './components/BottomNav'
import { CameraStage } from './components/CameraStage'
import { DataStudio } from './components/DataStudio'
import { EmergencyView } from './components/EmergencyView'
import { FavoritesView } from './components/FavoritesView'
import { HistoryView } from './components/HistoryView'
import { HomeView } from './components/HomeView'
import { ModelPanel } from './components/ModelPanel'
import { SamplesPanel } from './components/SamplesPanel'
import { SettingsView } from './components/SettingsView'
import { TopBar } from './components/TopBar'
import { VideoTrain } from './components/VideoTrain'
import { AppStateProvider, useAppState } from './state/AppState'
import { PaywallModal } from './components/PaywallModal'
import { AdminPanel } from './components/AdminPanel'
import { loadAccount } from './storage/account'
import { effectiveStatus, useSubscription } from './storage/subscription'

function Shell() {
  const subscription = useSubscription()
  const expired = effectiveStatus(subscription) === 'expired'
  const [paywallOpen, setPaywallOpen] = useState(false)
  const [expiredDismissed, setExpiredDismissed] = useState(false)
  const { setTab } = useAppState()
  useEffect(() => {
    const openAdmin = () => {
      if (loadAccount().role === 'admin') setTab('admin')
    }
    window.addEventListener('engelsiz-open-admin', openAdmin)
    return () => window.removeEventListener('engelsiz-open-admin', openAdmin)
  }, [setTab])
  const { tab, studioFocus, modelJump, seededNotice, dismissSeedNotice, backupRestoredNotice, dismissBackupRestoredNotice, clearSeedSamples } = useAppState()
  // Stüdyo: camera stays open; the two teaching sections start collapsed (accordion).
  const [dataStudioOpen, setDataStudioOpen] = useState(false)
  const [videoTrainOpen, setVideoTrainOpen] = useState(false)

  useEffect(() => {
    if (tab === 'studio' && studioFocus === 'model') {
      const frame = window.requestAnimationFrame(() => {
        document.getElementById('model-egitimi')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
      return () => window.cancelAnimationFrame(frame)
    }
    window.scrollTo(0, 0)
  }, [tab, studioFocus, modelJump])

  return (
    <div className="app-shell">
      <TopBar onOpenPaywall={() => setPaywallOpen(true)} />
      {paywallOpen ? <PaywallModal onClose={() => setPaywallOpen(false)} /> : null}
      {!paywallOpen && expired && !expiredDismissed ? (
        <PaywallModal onClose={() => setExpiredDismissed(true)} />
      ) : null}

      {seededNotice ? (
        <div className="notice" role="status">
          <p>
            Arayüzü hemen denemek için sentetik başlangıç örnekleri yüklendi. Bunlar gerçek TİD
            kaydı değildir; kendi <strong>Merhaba</strong> örneklerinizi toplayarak değiştirebilirsiniz.
          </p>
          <div className="toolbar-actions">
            <button type="button" className="btn ghost" onClick={dismissSeedNotice}>
              Anladım
            </button>
            <button type="button" className="btn ghost" onClick={() => void clearSeedSamples()}>
              Sentetik örnekleri sil
            </button>
          </div>
        </div>
      ) : null}

      {backupRestoredNotice ? (
        <div className="notice" role="status">
          <p>{backupRestoredNotice}</p>
          <div className="toolbar-actions">
            <button type="button" className="btn ghost" onClick={dismissBackupRestoredNotice}>
              Anladım
            </button>
          </div>
        </div>
      ) : null}

      <main
        id="icerik"
        className={
          tab === 'home'
            ? 'home-layout'
            : tab === 'emergency'
              ? 'layout single emergency-layout'
              : tab === 'studio'
                ? 'layout'
                : 'layout single'
        }
      >
        {tab === 'home' ? (
          <div className="home-column">
            <HomeView />
          </div>
        ) : null}
        {tab === 'studio' ? (
          <>
            <CameraStage />
            <div className="stack">
              <section className="panel samples-panel studio-accordion">
                <button
                  type="button"
                  className="samples-toggle"
                  aria-expanded={dataStudioOpen}
                  aria-controls="kamerayla-ogret"
                  onClick={() => setDataStudioOpen((open) => !open)}
                >
                  <span className="samples-toggle-title">Kamerayla Yeni İşaret Öğret</span>
                  <span className={`samples-chevron ${dataStudioOpen ? 'open' : ''}`} aria-hidden="true" />
                </button>
                <div
                  id="kamerayla-ogret"
                  className={`samples-collapse ${dataStudioOpen ? 'open' : ''}`}
                  aria-hidden={!dataStudioOpen}
                >
                  <div className="samples-collapse-inner studio-accordion-inner" inert={!dataStudioOpen}>
                    <DataStudio />
                  </div>
                </div>
              </section>
              <section className="panel samples-panel studio-accordion">
                <button
                  type="button"
                  className="samples-toggle"
                  aria-expanded={videoTrainOpen}
                  aria-controls="videodan-ogret-accordion"
                  onClick={() => setVideoTrainOpen((open) => !open)}
                >
                  <span className="samples-toggle-title">Videodan TİD Eğitimi</span>
                  <span className={`samples-chevron ${videoTrainOpen ? 'open' : ''}`} aria-hidden="true" />
                </button>
                <div
                  id="videodan-ogret-accordion"
                  className={`samples-collapse ${videoTrainOpen ? 'open' : ''}`}
                  aria-hidden={!videoTrainOpen}
                >
                  <div className="samples-collapse-inner studio-accordion-inner" inert={!videoTrainOpen}>
                    <VideoTrain />
                  </div>
                </div>
              </section>
              <ModelPanel />
              <SamplesPanel />
            </div>
          </>
        ) : null}
        {tab === 'emergency' ? <EmergencyView /> : null}
        {tab === 'history' ? <HistoryView /> : null}
        {tab === 'favorites' ? <FavoritesView /> : null}
        {tab === 'settings' ? <SettingsView /> : null}
        {tab === 'admin' && loadAccount().role === 'admin' ? <AdminPanel /> : null}
      </main>

      <BottomNav />
    </div>
  )
}

export default function App() {
  const [signedIn, setSignedIn] = useState(() => loadProfile() !== null)
  // Intro plays ONLY right after signing in from LoginGate; reopening the app
  // while already signed in goes straight to the main app.
  const [showIntro, setShowIntro] = useState(false)
  const wasSignedIn = useRef(signedIn)

  useEffect(() => {
    const sync = () => {
      const next = loadProfile() !== null
      // Play the intro right after a fresh sign-in from LoginGate (once per login).
      if (next && !wasSignedIn.current) setShowIntro(true)
      if (!next) setShowIntro(false)
      wasSignedIn.current = next
      setSignedIn(next)
    }
    sync()
    window.addEventListener(PROFILE_CHANGED_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(PROFILE_CHANGED_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  if (!signedIn) return <LoginGate />

  // Keep the main app (and its camera permission prompt) unmounted until the intro ends.
  if (showIntro) return <IntroReveal onComplete={() => setShowIntro(false)} />

  return (
    <AppStateProvider>
      <Shell />
    </AppStateProvider>
  )
}
