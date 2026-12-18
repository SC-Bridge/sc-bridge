import { useId } from 'react'
import { focusRing } from './focusRing'

// A text or number box with a visible label. unit is shown in the label
// ("Buy price (aUEC)"), so it is read with the field too. Other props (type,
// min, inputMode, placeholder) go to the input.
export default function TextField({ label, unit, value, onChange, className = '', ...rest }) {
  const id = useId()
  const name = unit ? `${label} (${unit})` : label
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="text-sm text-ink-muted">{name}</label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`min-h-11 w-full rounded-lg border border-line bg-surface-card px-3 text-base text-ink placeholder:text-ink-muted ${focusRing}`}
        {...rest}
      />
    </div>
  )
}
