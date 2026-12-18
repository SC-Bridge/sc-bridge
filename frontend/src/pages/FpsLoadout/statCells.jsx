// frontend/src/pages/FpsLoadout/statCells.jsx
//
// Shared bench stat cells for StatsGrid and ArmourStatsGrid: every cell
// always renders, only values change, so the grid never jumps as sliders move.
// Better reads in the accent and bold, worse in plain ink; the words carry
// the meaning, not colour alone.

export const EM_DASH = '—'
export const fmt = (v, d = 0) => (v == null ? null : Number(v).toFixed(d))

export function pctDelta(base, build) {
  if (base == null || build == null || base === 0) return null
  return ((build - base) / base) * 100
}

export const TONE = { better: 'font-semibold text-accent', worse: 'text-ink', same: 'text-ink-muted' }

export function DeltaSub({ deltaPct, suffix }) {
  if (deltaPct == null || Math.abs(deltaPct) < 0.05) {
    return <span className="text-ink-muted">{suffix}</span>
  }
  const sign = deltaPct > 0 ? '+' : ''
  return (
    <>
      <span className={deltaPct > 0 ? TONE.better : TONE.worse}>{sign}{deltaPct.toFixed(0)}%</span>
      {suffix ? <span className="text-ink-muted">, {suffix}</span> : null}
    </>
  )
}

// dyn: the value moves with the sliders or attachments (marked with an
// accent edge). na: nothing to show for this item.
export function Cell({ label, value, sub, dyn = false, na = false }) {
  return (
    <div
      data-testid="stat-cell"
      data-moves={dyn ? 'true' : undefined}
      className={`min-h-16 rounded-lg border border-line bg-surface-card px-3 py-2 ${dyn ? 'border-l-2 border-l-accent' : ''}`}
    >
      <div className="text-sm text-ink-muted">{label}</div>
      <div className={`text-base font-semibold tabular-nums ${na ? 'text-ink-muted' : 'text-ink'}`}>
        {value == null ? EM_DASH : value}
      </div>
      {sub != null && <div className="text-sm text-ink-muted">{sub}</div>}
    </div>
  )
}
