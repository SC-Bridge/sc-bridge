import { useMemo } from 'react'
import { applyOverrides, loadoutTotals, totalsSections } from './slotGroups'

// Totals of the fitted parts (UX overhaul plan 17a). Each changed total says
// what it was with the ship's stock parts, in words, not by colour alone.

function TotalsCard({ title, rows }) {
  return (
    <div className="rounded-xl border border-line bg-surface-card p-5">
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      <dl className="mt-3 divide-y divide-line">
        {rows.map(({ label, value, was }) => (
          <div key={label} className="flex items-baseline justify-between gap-4 py-2">
            <dt className="text-sm text-ink-muted">{label}</dt>
            <dd className="text-right">
              <span className={`text-base ${was ? 'font-semibold text-accent' : 'text-ink'}`}>{value}</span>
              {was && <span className="block text-sm text-ink-muted">was {was}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

const withUnit = (v, unit) => (Number(v) > 0 ? `${Number(v).toLocaleString(undefined, { maximumFractionDigits: 1 })} ${unit}` : null)

// The ship's own figures: no part on this page changes them.
function flightRows(ship) {
  return [
    { label: 'SCM speed', value: withUnit(ship?.speed_scm, 'm/s') },
    { label: 'Max speed', value: withUnit(ship?.speed_max, 'm/s') },
    { label: 'Hydrogen fuel', value: withUnit(ship?.fuel_capacity_hydrogen, 'SCU') },
    { label: 'Quantum fuel', value: withUnit(ship?.fuel_capacity_quantum, 'SCU') },
  ].filter((r) => r.value)
}

export default function LoadoutTotals({ components, overrides, ship }) {
  const sections = useMemo(() => {
    const stock = loadoutTotals(components)
    const now = loadoutTotals(applyOverrides(components, overrides))
    return totalsSections(stock, now)
  }, [components, overrides])
  const noStockParts = useMemo(() => {
    const stock = loadoutTotals(components)
    return stock.power === 0 && stock.cooling === 0 && stock.shieldHp === 0 && stock.qtSpeed === 0
  }, [components])
  const flight = flightRows(ship)

  return (
    <section aria-label="Totals" className="space-y-4">
      <h2 className="font-wide text-xl font-semibold text-ink">Totals</h2>
      {noStockParts && (
        <p className="max-w-prose text-base text-ink-muted">
          The game files list no stock power plant, cooler, shield or quantum drive for this ship, so those totals start at zero.
          Fit parts below to see them.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {sections.map((s) => <TotalsCard key={s.title} title={s.title} rows={s.rows} />)}
        {flight.length > 0 && <TotalsCard title="Flight" rows={flight} />}
      </div>
    </section>
  )
}
