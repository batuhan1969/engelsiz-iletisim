import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { syncGeminiKeyStorage } from './ai/geminiSentence'

// Restore the Gemini API key from the IndexedDB mirror if localStorage lost it (and vice versa).
const geminiSync = syncGeminiKeyStorage().catch(() => undefined)

// Render after the key sync (max 1.5s) so the UI sees a restored key immediately.
void Promise.race([geminiSync, new Promise((resolve) => window.setTimeout(resolve, 1500))]).then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})

function registerPwa() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const native = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
  if (native?.isNativePlatform?.()) return

  // Reload at most once when a new service worker takes over from a previous one,
  // so the page picks up the freshly deployed bundle.
  const hadController = Boolean(navigator.serviceWorker.controller)
  let reloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return
    reloading = true
    window.location.reload()
  })

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' })
      .then((registration) => registration.update())
      .catch(() => undefined)
  })
}

registerPwa()
