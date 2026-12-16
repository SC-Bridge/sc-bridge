import { focusRing } from './focusRing'

// On/off switch for a setting that takes effect at once. The label is part of
// the button, so the whole row is the target.
export default function Toggle({ label, checked, onChange, className = '', ...rest }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`inline-flex min-h-11 items-center gap-3 rounded-lg text-base text-ink ${focusRing} ${className}`}
      {...rest}
    >
      <span aria-hidden="true" className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-accent' : 'bg-line'}`}>
        <span className={`absolute left-0 top-0.5 h-5 w-5 rounded-full transition-transform ${checked ? 'translate-x-5 bg-surface-page' : 'translate-x-0.5 bg-ink-muted'}`} />
      </span>
      {label}
    </button>
  )
}
