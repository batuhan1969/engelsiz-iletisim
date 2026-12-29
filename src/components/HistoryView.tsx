import { useMemo, useState } from 'react'
import { speakText } from '../speech/tts'
import { useAppState } from '../state/AppState'

export function HistoryView() {
  const { history, removeHistory, clearHistory } = useAppState()
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('tr-TR')
    if (!needle) return history
    return history.filter(
      (item) =>
        item.sourceText.toLocaleLowerCase('tr-TR').includes(needle) ||
        item.translatedText.toLocaleLowerCase('tr-TR').includes(needle),
    )
  }, [history, query])

  return (
    <section className="panel library-panel">
      <div className="translate-head">
        <h2>Geçmiş</h2>
        <button type="button" className="btn ghost" onClick={clearHistory} disabled={history.length === 0}>
          Temizle
        </button>
      </div>
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Çevirilerde ara"
        aria-label="Geçmişte ara"
      />
      {filtered.length === 0 ? (
        <p className="muted">
          {history.length === 0
            ? 'Henüz kayıtlı çeviri yok. Canlı tanımada oluşan çeviriler burada birikir.'
            : 'Aramayla eşleşen çeviri yok.'}
        </p>
      ) : (
        <ul className="library-list">
          {filtered.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.sourceText}</strong>
                <p>
                  {item.translatedText} · {item.targetLang}
                </p>
                <small className="muted">{new Date(item.createdAt).toLocaleString('tr-TR')}</small>
              </div>
              <div className="toolbar-actions">
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => speakText(item.translatedText, item.targetLang)}
                >
                  Seslendir
                </button>
                <button type="button" className="btn ghost" onClick={() => removeHistory(item.id)}>
                  Sil
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
