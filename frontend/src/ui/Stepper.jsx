import { Minus, Plus } from 'lucide-react'
import IconButton from './IconButton'

// A count set one step at a time: one fewer, the count, one more. label is the
// group's accessible name and names both buttons ("One more, Collected,
// Arrowhead"); visibleLabel is a short word shown before the count.
export default function Stepper({ label, visibleLabel, value, onChange, min = 0, max = 999, className = '' }) {
  const count = Number.isFinite(value) ? value : 0
  return (
    <div role="group" aria-label={label} className={`inline-flex items-center gap-1 ${className}`}>
      {visibleLabel && <span aria-hidden="true" className="pr-1 text-sm text-ink-muted">{visibleLabel}</span>}
      <IconButton
        label={`One fewer, ${label}`}
        icon={Minus}
        disabled={count <= min}
        onClick={() => onChange(count - 1)}
        className="border border-line bg-surface-card"
      />
      <span aria-live="polite" className="min-w-8 text-center text-base font-semibold tabular-nums text-ink">{count}</span>
      <IconButton
        label={`One more, ${label}`}
        icon={Plus}
        disabled={count >= max}
        onClick={() => onChange(count + 1)}
        className="border border-line bg-surface-card"
      />
    </div>
  )
}
