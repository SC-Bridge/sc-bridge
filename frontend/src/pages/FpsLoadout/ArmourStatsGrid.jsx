// frontend/src/pages/FpsLoadout/ArmourStatsGrid.jsx
//
// Armour stat grid (issue 200, slice 2): six resistances, temperature range,
// weight and slot. Same no-reflow contract as the
// weapon StatsGrid: every cell always renders; only values change.
import { Cell, EM_DASH, pctDelta, DeltaSub } from './statCells'

const RESISTS = [
  ['resist_physical', 'Physical'],
  ['resist_energy', 'Energy'],
  ['resist_distortion', 'Distortion'],
  ['resist_thermal', 'Thermal'],
  ['resist_biochemical', 'Biochem'],
  ['resist_stun', 'Stun'],
]

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const pct = (v) => (v == null ? null : `${Math.round(v * 100)}%`)

export default function ArmourStatsGrid({ baseStats, stats }) {
  const base = baseStats || {}
  const s = stats || {}
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="armour-stats-grid">
      {RESISTS.map(([key, label]) => (
        <Cell key={key} label={label} value={pct(s[key])} dyn={s[key] !== base[key]}
          sub={<DeltaSub deltaPct={pctDelta(base[key], s[key])} suffix="resist" />} na={s[key] == null} />
      ))}
      <Cell label="Temperature range"
        value={s.temperature_min == null && s.temperature_max == null ? null
          : `${s.temperature_min == null ? EM_DASH : Math.round(s.temperature_min) + '°'} / ${s.temperature_max == null ? EM_DASH : Math.round(s.temperature_max) + '°'}`}
        sub="survivable" na={s.temperature_min == null && s.temperature_max == null} />
      <Cell label="Weight" value={s.weight == null ? null : String(s.weight)}
        sub="kg" na={s.weight == null} />
      <Cell label="Slot" value={base.armour_slot ? cap(base.armour_slot) : null}
        sub={base.armour_weight ? `${cap(base.armour_weight)} armour` : null} na={!base.armour_slot} />
    </div>
  )
}
