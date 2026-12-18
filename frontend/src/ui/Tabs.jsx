import { useId, useRef } from 'react'
import { focusRing } from './focusRing'
import { nextIndex } from './rovingKeys'

const KEYS = { prev: ['ArrowLeft'], next: ['ArrowRight'] }

// WAI-ARIA tabs with automatic activation: arrows move focus and select.
// tabs: [{ id, label, content }]. Only the selected panel is rendered.
export default function Tabs({ label, tabs, value, onChange, className = '' }) {
  const base = useId()
  const refs = useRef([])
  const selected = Math.max(0, tabs.findIndex((t) => t.id === value))

  function onKeyDown(e) {
    const i = nextIndex(e.key, selected, tabs.length, KEYS)
    if (i === null) return
    e.preventDefault()
    onChange(tabs[i].id)
    refs.current[i]?.focus()
  }

  const active = tabs[selected]
  return (
    <div className={className}>
      <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line" onKeyDown={onKeyDown}>
        {tabs.map((t, i) => {
          const isSelected = i === selected
          return (
            <button
              key={t.id}
              ref={(el) => { refs.current[i] = el }}
              type="button"
              role="tab"
              id={`${base}-tab-${t.id}`}
              aria-selected={isSelected}
              aria-controls={`${base}-panel-${t.id}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onChange(t.id)}
              className={`-mb-px min-h-11 whitespace-nowrap border-b-2 px-4 text-sm transition-colors ${isSelected ? 'border-accent text-ink' : 'border-transparent text-ink-muted hover:text-ink'} ${focusRing}`}
            >
              {t.label}
            </button>
          )
        })}
      </div>
      {active && (
        <div
          role="tabpanel"
          id={`${base}-panel-${active.id}`}
          aria-labelledby={`${base}-tab-${active.id}`}
          tabIndex={0}
          className={`pt-4 ${focusRing}`}
        >
          {active.content}
        </div>
      )}
    </div>
  )
}
