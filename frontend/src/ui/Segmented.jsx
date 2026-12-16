import { useRef } from 'react'
import { focusRing } from './focusRing'
import { nextIndex } from './rovingKeys'

const KEYS = { prev: ['ArrowLeft', 'ArrowUp'], next: ['ArrowRight', 'ArrowDown'] }

// A small set of mutually exclusive choices, as a WAI-ARIA radio group.
// options: [{ value, label }].
export default function Segmented({ label, options, value, onChange, className = '' }) {
  const refs = useRef([])
  const checked = options.findIndex((o) => o.value === value)
  const tabStop = checked === -1 ? 0 : checked

  function onKeyDown(e) {
    const i = nextIndex(e.key, tabStop, options.length, KEYS)
    if (i === null || e.key === 'Home' || e.key === 'End') return
    e.preventDefault()
    onChange(options[i].value)
    refs.current[i]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={`inline-flex rounded-lg border border-line bg-surface-card p-1 ${className}`}
    >
      {options.map((o, i) => {
        const isChecked = i === checked
        return (
          <button
            key={o.value}
            ref={(el) => { refs.current[i] = el }}
            type="button"
            role="radio"
            aria-checked={isChecked}
            tabIndex={i === tabStop ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={`min-h-11 rounded-md px-4 text-sm transition-colors ${isChecked ? 'bg-ink text-surface-page' : 'text-ink-muted hover:text-ink'} ${focusRing}`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
