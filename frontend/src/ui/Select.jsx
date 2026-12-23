import { useId } from 'react'
import { ChevronDown } from 'lucide-react'
import { focusRing } from './focusRing'

// Native select with a visible label. options: [{ value, label }]; an entry
// { label, options: [...] } is a labelled group of options (<optgroup>).
// hideLabel keeps the label for screen readers only.
export default function Select({ label, value, onChange, options, hideLabel = false, className = '', ...rest }) {
  const id = useId()
  return (
    <div className={`inline-flex flex-col gap-1 ${className}`}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'text-sm text-ink-muted'}>{label}</label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`min-h-11 w-full appearance-none rounded-lg border border-line bg-surface-card pl-3 pr-10 text-base text-ink ${focusRing}`}
          {...rest}
        >
          {options.map((o) => (o.options ? (
            <optgroup key={`group-${o.label}`} label={o.label}>
              {o.options.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
            </optgroup>
          ) : <option key={o.value} value={o.value}>{o.label}</option>))}
        </select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted" />
      </div>
    </div>
  )
}
