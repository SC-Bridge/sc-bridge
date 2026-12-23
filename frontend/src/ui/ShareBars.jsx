// How a whole splits into parts: one row per part with its name, its share as
// a percentage in words, and a bar drawn against the largest part (the bar is
// for the eye only; the words carry the number). items: [{ key, label, share }]
// with share from 0 to 1. A share that cannot be shown is left out and logged.
// With nothing to show, nothing renders.
export default function ShareBars({ label, items, className = '' }) {
  const shown = (items || []).filter((it) => {
    const ok = typeof it.share === 'number' && Number.isFinite(it.share)
    if (!ok) console.warn(`ShareBars: no share for "${it.label}", left out`)
    return ok
  })
  if (shown.length === 0) return null
  const most = Math.max(...shown.map((it) => it.share))
  return (
    <ul aria-label={label} className={`space-y-2 ${className}`}>
      {shown.map((it) => (
        <li key={it.key} className="grid grid-cols-[7rem_minmax(0,1fr)_3.5rem] items-center gap-3">
          <span className="text-sm text-ink-muted">{it.label}</span>
          <span aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-line">
            <span data-bar className="block h-full rounded-full bg-accent" style={{ width: `${most > 0 ? Math.round((it.share / most) * 100) : 0}%` }} />
          </span>
          <span className="text-right text-base font-semibold tabular-nums text-ink">{Math.round(it.share * 100)}%</span>
        </li>
      ))}
    </ul>
  )
}
