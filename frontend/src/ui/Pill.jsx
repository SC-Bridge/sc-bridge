import { focusRing } from './focusRing'

// A filter chip that is on or off.
export default function Pill({ selected = false, className = '', children, ...rest }) {
  const state = selected
    ? 'border-ink bg-ink text-surface-page'
    : 'border-line bg-surface-card text-ink hover:bg-surface-raised'
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm transition-colors ${state} ${focusRing} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}
