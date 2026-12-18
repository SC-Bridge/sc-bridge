import { focusRing } from './focusRing'

// A value picked along a range (UX overhaul plan 25). One tab stop: the slider
// itself. Arrow keys move it by step, Page Up and Page Down by bigStep, Home
// and End to the ends; the value shows as text beside it and is what screen
// readers hear. label is the accessible name ("Quality, Barrel");
// visibleLabel, when given, is shown above the track. onChange gets the new
// value and how it changed ('key' or 'pointer'), so a caller can snap a drag
// to round numbers without fighting the keyboard.
const KEYS = {
  ArrowRight: (v, s) => v + s.step,
  ArrowUp: (v, s) => v + s.step,
  ArrowLeft: (v, s) => v - s.step,
  ArrowDown: (v, s) => v - s.step,
  PageUp: (v, s) => v + s.bigStep,
  PageDown: (v, s) => v - s.bigStep,
  Home: (v, s) => s.min,
  End: (v, s) => s.max,
}

export default function Slider({
  label, visibleLabel, value, onChange, min = 0, max = 100, step = 1, bigStep = 10,
  format = (n) => n.toLocaleString('en-US'), className = '',
}) {
  const current = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min
  const text = format(current)

  function onKeyDown(e) {
    const move = KEYS[e.key]
    if (!move) return
    e.preventDefault()
    const next = Math.min(max, Math.max(min, move(current, { step, bigStep, min, max })))
    if (next !== current) onChange(next, 'key')
  }

  return (
    <div className={`space-y-1 ${className}`}>
      <div className="flex items-baseline justify-between gap-3">
        {visibleLabel && <span aria-hidden="true" className="text-sm text-ink-muted">{visibleLabel}</span>}
        <span data-slider-value aria-hidden="true" className="ml-auto text-base font-semibold tabular-nums text-ink">{text}</span>
      </div>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={text}
        aria-valuenow={current}
        min={min}
        max={max}
        step={step}
        value={current}
        onKeyDown={onKeyDown}
        onChange={(e) => onChange(Number(e.target.value), 'pointer')}
        className={`block h-11 w-full cursor-pointer accent-accent ${focusRing}`}
      />
    </div>
  )
}
