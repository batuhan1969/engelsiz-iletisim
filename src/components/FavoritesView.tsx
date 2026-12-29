import { speakText } from '../speech/tts'
import { useAppState } from '../state/AppState'

export function FavoritesView() {
  const { favorites, removeFavorite } = useAppState()

  return (
    <section className="panel library-panel">
      <h2>Favoriler</h2>
      {favorites.length === 0 ? (
        <p className="muted">Yıldızladığınız ifadeler burada durur. Anasayfadaki yıldız ile kaydedin.</p>
      ) : (
        <ul className="library-list">
          {favorites.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.sourceText}</strong>
                <p>
                  {item.translatedText} · {item.targetLang}
                </p>
              </div>
              <div className="toolbar-actions">
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => speakText(item.translatedText, item.targetLang)}
                >
                  Seslendir
                </button>
                <button type="button" className="btn ghost" onClick={() => removeFavorite(item.id)}>
                  Kaldır
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
