import { useMemo, useState } from 'react'
import { speakTurkish, stopSpeaking } from '../speech/tts'
import { useAppState } from '../state/AppState'
import { BrandFooter } from './BrandFooter'

type ServiceId = 'ambulance' | 'police' | 'fire'

type Service = {
  id: ServiceId
  title: string
  subtitle: string
  numbers: string
  accent: string
  statement: string
}

const SERVICES: Service[] = [
  {
    id: 'ambulance',
    title: 'Ambulans',
    subtitle: 'Tıbbi acil',
    numbers: '112',
    accent: 'rose',
    statement: 'İşitme engelliyim. Acil ambulans yardımına ihtiyacım var.',
  },
  {
    id: 'police',
    title: 'Polis',
    subtitle: 'Güvenlik',
    numbers: '112 / 155',
    accent: 'blue',
    statement: 'İşitme engelliyim. Acil polis yardımına ihtiyacım var.',
  },
  {
    id: 'fire',
    title: 'İtfaiye',
    subtitle: 'Yangın ve kurtarma',
    numbers: '112 / 110',
    accent: 'amber',
    statement: 'İşitme engelliyim. Acil itfaiye yardımına ihtiyacım var.',
  },
]

function ServiceIcon({ id }: { id: ServiceId }) {
  if (id === 'ambulance') {
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <rect x="8" y="16" width="24" height="16" rx="3" />
        <path d="M32 20h6l4 6v6h-10" />
        <circle cx="16" cy="34" r="3.2" />
        <circle cx="34" cy="34" r="3.2" />
        <path d="M20 20v8M16 24h8" />
      </svg>
    )
  }
  if (id === 'police') {
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <path d="M24 6 38 12v10c0 9-6 16-14 20-8-4-14-11-14-20V12L24 6Z" />
        <path d="M24 16v12M18 22h12" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24 6c2 7-4 9-2 15 4-3 8-2 10 3 3 7-2 16-8 18-8 2-16-5-16-14 0-8 6-12 8-18 1 4 4 6 8 4-2-3-2-6 0-8Z" />
    </svg>
  )
}

function mapsLink(lat: number, lng: number) {
  return `https://maps.google.com/?q=${lat.toFixed(5)},${lng.toFixed(5)}`
}

export function EmergencyView() {
  const { openHomeSigning, setTab } = useAppState()
  const [selected, setSelected] = useState<ServiceId | null>(null)
  const [armed, setArmed] = useState(false)
  const [locationLine, setLocationLine] = useState('')
  const [locating, setLocating] = useState(false)
  const [statusNote, setStatusNote] = useState('')
  const [speaking, setSpeaking] = useState(false)

  const service = SERVICES.find((item) => item.id === selected) ?? null
  const message = useMemo(() => {
    if (!service) return ''
    return locationLine ? `${service.statement} ${locationLine}` : service.statement
  }, [locationLine, service])

  const choose = (id: ServiceId) => {
    setSelected(id)
    setArmed(false)
    setStatusNote('')
    stopSpeaking()
    setSpeaking(false)
  }

  const speak = () => {
    if (!message) return
    const started = speakTurkish(message)
    setSpeaking(started)
    if (!started) setStatusNote('Bu tarayıcı sesli okumayı desteklemiyor. Metni kopyalayabilirsiniz.')
  }

  const copy = async () => {
    if (!message) return
    try {
      await navigator.clipboard.writeText(message)
      setStatusNote('Metin kopyalandı.')
    } catch {
      setStatusNote('Kopyalama başarısız. Metni elle seçebilirsiniz.')
    }
  }

  const addLocation = () => {
    if (!navigator.geolocation) {
      setStatusNote('Bu tarayıcı konum bilgisini desteklemiyor.')
      return
    }
    setLocating(true)
    setStatusNote('Konum isteniyor…')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude
        const lng = position.coords.longitude
        setLocationLine(`Konumum: ${lat.toFixed(5)}, ${lng.toFixed(5)} — ${mapsLink(lat, lng)}`)
        setStatusNote('Konum mesaja eklendi.')
        setLocating(false)
      },
      () => {
        setStatusNote('Konum alınamadı. İzin vermediyseniz mesaj konumsuz kalır.')
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    )
  }

  return (
    <>
      <section className="emergency-view" aria-labelledby="acil-yardim">
        <div className="emergency-head">
          <div>
            <p className="eyebrow">Acil yardım</p>
            <h2 id="acil-yardim">Acil Yardım</h2>
            <p className="muted">
              Ambulans, polis veya itfaiye seçin. 112 yalnızca ikinci onaydan sonra aranır.
            </p>
          </div>
          <button type="button" className="btn ghost" onClick={() => setTab('home')}>
            Anasayfa
          </button>
        </div>

        <div className="emergency-grid" role="list">
          {SERVICES.map((item) => {
            const active = selected === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="listitem"
                className={`emergency-card ${item.accent} ${active ? 'selected' : ''}`}
                aria-pressed={active}
                onClick={() => choose(item.id)}
              >
                <span className="emergency-icon">
                  <ServiceIcon id={item.id} />
                </span>
                <strong>{item.title}</strong>
                <span>{item.subtitle}</span>
                <em>{item.numbers}</em>
              </button>
            )
          })}
        </div>

        {service ? (
          <section className={`emergency-sheet ${service.accent}`} aria-labelledby="acil-eylem">
            <div className="emergency-switch" role="group" aria-label="Acil hizmet değiştir">
              {SERVICES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={item.id === service.id ? 'active' : ''}
                  aria-pressed={item.id === service.id}
                  onClick={() => choose(item.id)}
                >
                  {item.title}
                </button>
              ))}
            </div>

            <p className="eyebrow">{service.title}</p>
            <h3 id="acil-eylem">{service.title} için yardım</h3>
            <p className="emergency-statement">{message}</p>

            <div className="emergency-actions">
              {!armed ? (
                <button type="button" className="btn emergency-call" onClick={() => setArmed(true)}>
                  Acil Çağrı (112)
                </button>
              ) : (
                <div className="emergency-confirm">
                  <p>112 araması telefon uygulamasını açar. Onaylamadan arama başlamaz.</p>
                  <div className="toolbar-actions">
                    <a className="btn emergency-call" href="tel:112">
                      Onayla ve 112’yi Ara
                    </a>
                    <button type="button" className="btn ghost" onClick={() => setArmed(false)}>
                      Vazgeç
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="toolbar-actions emergency-tools">
              <button type="button" className="btn primary" onClick={speak}>
                Sesli Oku
              </button>
              <button
                type="button"
                className="btn ghost"
                onClick={() => {
                  stopSpeaking()
                  setSpeaking(false)
                }}
                disabled={!speaking}
              >
                Sesi durdur
              </button>
              <button type="button" className="btn ghost" onClick={() => void copy()}>
                Metni Kopyala
              </button>
              <button type="button" className="btn ghost" onClick={addLocation} disabled={locating}>
                Konumumu Ekle
              </button>
              <button type="button" className="btn ghost" onClick={() => openHomeSigning('Yardım')}>
                Avatar ile Yardım
              </button>
            </div>
            <p className="muted small" role="status">
              {statusNote || 'Konum yalnızca Konumumu Ekle’ye bastığınızda istenir.'}
            </p>
          </section>
        ) : (
          <p className="muted emergency-hint">Bir hizmet seçince çağrı, sesli metin ve konum araçları açılır.</p>
        )}
      </section>
      <BrandFooter />
    </>
  )
}
