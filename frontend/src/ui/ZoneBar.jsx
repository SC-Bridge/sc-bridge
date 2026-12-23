// Stretches of a scale from 0 to 1 marked on one bar: the mining charge
// window, and the overcharge past it. For the eye only; the page says the
// numbers in words. zones: [{ key, from, to, tone? }], tone 'accent'
// (default) or 'muted'. A zone that cannot be placed is left out and logged.
const TONE = { accent: 'bg-accent', muted: 'bg-ink-muted' }
const clamp = (v) => Math.min(1, Math.max(0, v))
const pct = (v) => `${Math.round(v * 1000) / 10}%`

export default function ZoneBar({ zones, className = '' }) {
  const shown = (zones || []).filter((z) => {
    const ok = Number.isFinite(z.from) && Number.isFinite(z.to)
    if (!ok) console.warn(`ZoneBar: zone "${z.key}" has no place on the scale, left out`)
    return ok
  })
  return (
    <div aria-hidden="true" className={`relative h-4 overflow-hidden rounded-full bg-line ${className}`}>
      {shown.map((z) => {
        const from = clamp(z.from)
        const to = Math.max(from, clamp(z.to))
        return (
          <span
            key={z.key}
            data-zone={z.key}
            className={`absolute inset-y-0 ${TONE[z.tone] || TONE.accent}`}
            style={{ left: pct(from), width: pct(Math.max(to - from, 0.005)) }}
          />
        )
      })}
    </div>
  )
}
