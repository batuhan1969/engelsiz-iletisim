const HIGHLIGHTS = [
  { icon: '✋', label: 'İşaret Dili Algılama' },
  { icon: '◈', label: 'Yapay Zeka İle Anlamlandırma' },
  { icon: '⇄', label: 'TR → EN Anında Çeviri' },
  { icon: '♪', label: 'Sesli ve Yazılı Anlatım' },
]

export function BrandFooter() {
  return (
    <footer className="brand-footer">
      <div className="highlight-row">
        {HIGHLIGHTS.map((item) => (
          <div key={item.label} className="highlight">
            <span>{item.icon}</span>
            <small>{item.label}</small>
          </div>
        ))}
      </div>
      <p className="brand-pill">Daha kapsayıcı bir dünya için... Atlas 0-1</p>
    </footer>
  )
}
