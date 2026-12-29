import { useEffect, useRef, useState } from 'react'
import { AtlasLogo } from '../brand/AtlasLogo'
import { useAppState, type TabId } from '../state/AppState'
import { badgeLabel, effectiveStatus, useSubscription } from '../storage/subscription'
import { ACCOUNT_EVENT, loadAccount } from '../storage/account'

const MENU: Array<{ id: TabId; label: string }> = [
  { id: 'history', label: 'Geçmiş' },
  { id: 'favorites', label: 'Favoriler' },
  { id: 'settings', label: 'Ayarlar' },
]

export function TopBar({ onOpenPaywall }: { onOpenPaywall?: () => void }) {
  const subscription = useSubscription()
  const { tab, setTab } = useAppState()
  const [open, setOpen] = useState(false)
  const [role, setRole] = useState(() => loadAccount().role)
  useEffect(() => {
    const sync = () => setRole(loadAccount().role)
    window.addEventListener(ACCOUNT_EVENT, sync)
    return () => window.removeEventListener(ACCOUNT_EVENT, sync)
  }, [])
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <header className="top-bar">
      <div className="top-left" ref={menuRef}>
        <AtlasLogo size={34} />
        <button
          type="button"
          className="icon-btn"
          aria-expanded={open}
          aria-controls="ust-menu"
          aria-label="Menü"
          onClick={() => setOpen((value) => !value)}
        >
          ☰
        </button>
        {open ? (
          <nav className="view-drawer" id="ust-menu" aria-label="Geçmiş, favoriler ve ayarlar">
            {MENU.map((item) => (
              <button
                key={item.id}
                type="button"
                className={tab === item.id ? 'active' : ''}
                onClick={() => {
                  setTab(item.id)
                  setOpen(false)
                }}
              >
                {item.label}
              </button>
            ))}
            {role === 'admin' ? (
              <button
                type="button"
                className={tab === 'admin' ? 'active' : ''}
                onClick={() => {
                  setTab('admin')
                  setOpen(false)
                }}
              >
                Yönetim Paneli
              </button>
            ) : null}
          </nav>
        ) : null}
      </div>
      <div className="wordmark">
        <strong>ATLAS 0-1</strong>
        <span>ATLAS CONNECT — ENGELSİZ İLETİŞİM, SINIRSIZ DÜNYA.</span>
      </div>
      <div className="top-right">
        <button
          type="button"
          className={'plan-badge plan-' + effectiveStatus(subscription)}
          onClick={onOpenPaywall}
          aria-label="Abonelik ve plan"
        >
          {badgeLabel(subscription)}
        </button>
        <button
          type="button"
          className={`sos-quick ${tab === 'emergency' ? 'active' : ''}`}
          onClick={() => setTab('emergency')}
          aria-label="Acil yardım"
        >
          <span>Acil</span>
          <small>SOS</small>
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="Ayarlar"
          onClick={() => setTab('settings')}
        >
          ⚙
        </button>
      </div>
    </header>
  )
}
