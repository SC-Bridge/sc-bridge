import { focusRing } from './focusRing'

// Native checkbox. The whole label row is the 44 px target.
export default function Checkbox({ label, checked, onChange, className = '', ...rest }) {
  return (
    <label className={`inline-flex min-h-11 cursor-pointer items-center gap-3 text-base text-ink ${className}`}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className={`h-5 w-5 cursor-pointer rounded accent-accent ${focusRing}`}
        {...rest}
      />
      {label}
    </label>
  )
}
