import { useId, useRef, useEffect } from 'react'
import { focusRing } from './focusRing'
import { nextIndex } from './rovingKeys'

const KEYS = { prev: ['ArrowLeft'], next: ['ArrowRight'] }

// WAI-ARIA tabs with automatic activation: arrows move focus and select.
// tabs: [{ id, label, content }]. Only the selected panel is rendered.
export default function Tabs({ label, tabs, value, onChange, className = '' }) {
  const base = useId()
  const refs = useRef([])
  const listRef = useRef(null)
  const selected = Math.max(0, tabs.findIndex((t) => t.id === value))

  // On a narrow screen the row scrolls sideways: keep the selected tab in
  // view (a page opened at ?tab=sessions showed Profile first). Only the row
  // scrolls, never the page.
  useEffect(() => {
    const list = listRef.current
    const tab = refs.current[selected]
    if (!list || !tab) return
    const start = tab.offsetLeft
    const end = start + tab.offsetWidth
    if (start < list.scrollLeft) list.scrollLeft = start
    else if (end > list.scrollLeft + list.clientWidth) list.scrollLeft = end - list.clientWidth
  }, [selected])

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
      <div ref={listRef} role="tablist" aria-label={label} className="relative flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line" onKeyDown={onKeyDown}>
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
