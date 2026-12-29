import { useMemo, useState } from 'react'
import {
  STARTER_CATEGORIES,
  STARTER_LABELS,
  customLabels,
  starterProgress,
  type StarterCategoryId,
} from '../data/tidStarter'

type FilterId = 'all' | 'custom' | StarterCategoryId

type LabelCatalogProps = {
  labels: string[]
  counts: Record<string, number>
  selected: string
  onSelect: (label: string) => void
  heading?: string
}

export function LabelCatalog({ labels, counts, selected, onSelect, heading }: LabelCatalogProps) {
  const [filter, setFilter] = useState<FilterId>('all')
  const extras = useMemo(() => customLabels(labels), [labels])
  const progress = starterProgress(counts)

  const visible = useMemo(() => {
    if (filter === 'all') return [...STARTER_LABELS, ...extras]
    if (filter === 'custom') return extras
    return STARTER_CATEGORIES.find((category) => category.id === filter)?.words ?? []
  }, [extras, filter])

  return (
    <div className="label-catalog">
      {heading ? <h3>{heading}</h3> : null}
      <div className="catalog-progress">
        <p className="catalog-progress-text">
          <strong>
            {progress.sampled} / {progress.total} kelime örnekli
          </strong>
          <span className="muted small">Kamera ve video örnekleri · 3+ onay</span>
        </p>
        <div
          className="progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.sampled}
          aria-label={`${progress.sampled} / ${progress.total} kelime örnekli`}
        >
          <div style={{ width: `${Math.round((progress.sampled / progress.total) * 100)}%` }} />
        </div>
      </div>

      <div className="catalog-filters" role="tablist" aria-label="Kelime kategorileri">
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'all'}
          className={filter === 'all' ? 'chip selected' : 'chip'}
          onClick={() => setFilter('all')}
        >
          Tümü
        </button>
        {STARTER_CATEGORIES.map((category) => (
          <button
            key={category.id}
            type="button"
            role="tab"
            aria-selected={filter === category.id}
            className={filter === category.id ? 'chip selected' : 'chip'}
            onClick={() => setFilter(category.id)}
          >
            {category.label}
          </button>
        ))}
        {extras.length > 0 ? (
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'custom'}
            className={filter === 'custom' ? 'chip selected' : 'chip'}
            onClick={() => setFilter('custom')}
          >
            Özel
          </button>
        ) : null}
      </div>

      <div className="chip-row catalog-words" role="listbox" aria-label="İşaret etiketleri">
        {visible.map((label) => {
          const count = counts[label] ?? 0
          const ready = count >= 3
          return (
            <button
              key={label}
              type="button"
              role="option"
              aria-selected={selected === label}
              aria-label={`${label}, ${count} örnek${ready ? ', yeterli örnek' : ''}`}
              className={`chip ${selected === label ? 'selected' : ''} ${ready ? 'ready' : ''}`}
              onClick={() => onSelect(label)}
            >
              {label}
              <span className="chip-count">
                {count}
                {ready ? (
                  <span className="chip-check" aria-hidden="true">
                    ✓
                  </span>
                ) : null}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
