import { useAppState, type TabId } from '../state/AppState'

const ITEMS: Array<{ id: TabId | 'model'; label: string; icon: string; sos?: boolean }> = [
  { id: 'home', label: 'Anasayfa', icon: '⌂' },
  { id: 'emergency', label: 'Acil', icon: 'SOS', sos: true },
  { id: 'studio', label: 'Stüdyo', icon: '▣' },
  { id: 'model', label: 'Modelleme', icon: '◈' },
]

export function BottomNav() {
  const { tab, setTab, studioFocus, openModeling } = useAppState()

  return (
    <nav className="bottom-nav" aria-label="Ana bölümler">
      {ITEMS.map((item) => {
        const active =
          item.id === 'model'
            ? tab === 'studio' && studioFocus === 'model'
            : item.id === 'studio'
              ? tab === 'studio' && studioFocus !== 'model'
              : tab === item.id
        return (
          <button
            key={item.id}
            type="button"
            className={`${active ? 'nav-item active' : 'nav-item'}${item.sos ? ' sos' : ''}`}
            onClick={() => (item.id === 'model' ? openModeling() : setTab(item.id))}
            aria-current={active ? 'page' : undefined}
            aria-label={item.sos ? 'Acil yardım' : undefined}
          >
            <span className="nav-icon">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        )
      })}
    </nav>
  )
}
