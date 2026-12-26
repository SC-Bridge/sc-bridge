import { useId } from 'react'
import { focusRing } from './focusRing'

// A box for longer text with a visible label. With maxLength it says how much
// room is left under the box. Enter is left to the caller (onKeyDown), so a
// chat box can send on Enter. Other props (placeholder, rows) go to the box.
export default function TextArea({ label, value, onChange, maxLength, rows = 3, className = '', ...rest }) {
  const id = useId()
  const countId = `${id}-count`
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="text-sm text-ink-muted">{label}</label>
      <textarea
        id={id}
        value={value}
        rows={rows}
        maxLength={maxLength}
        aria-describedby={maxLength ? countId : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full resize-y rounded-lg border border-line bg-surface-card px-3 py-2 text-base text-ink placeholder:text-ink-muted ${focusRing}`}
        {...rest}
      />
      {maxLength && (
        <p id={countId} className="text-right text-sm text-ink-muted">
          {`${value.length.toLocaleString('en-US')} of ${maxLength.toLocaleString('en-US')} characters`}
        </p>
      )}
    </div>
  )
}
