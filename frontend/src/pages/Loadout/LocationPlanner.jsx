import { useState, useMemo, useId } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { focusRing } from '../../ui/focusRing'
import { groupLoadoutByLocation, fmtInt } from './loadoutHelpers'

const aUEC = (v) => `${fmtInt(v)} aUEC`
const withQty = (item) => (item.qty > 1 ? `${item.qty} × ${item.name}` : item.name)

// Where to buy each part of the current loadout, grouped by the cheapest
// shop, with each shop's subtotal and a total. Parts no shop sells go in their
// own group. Shop data rides on each component, so nothing extra is fetched.
export default function LocationPlanner({ components }) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const { groups, lootOnly, totalCost } = useMemo(() => groupLoadoutByLocation(components), [components])

  const shopCount = groups.length
  if (shopCount === 0 && lootOnly.length === 0) return null

  const summary = [
    `${shopCount} shop${shopCount === 1 ? '' : 's'}`,
    lootOnly.length > 0 ? `${lootOnly.length} not sold` : null,
    totalCost > 0 ? aUEC(totalCost) : null,
  ].filter(Boolean).join(', ')

  return (
    <section aria-label="Location Planner" className="rounded-xl border border-line bg-surface-card">
      <h2>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          className={`flex min-h-11 w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-5 py-4 text-left hover:bg-surface-raised ${focusRing}`}
        >
          {open
            ? <ChevronDown aria-hidden="true" className="h-5 w-5 text-ink-muted" />
            : <ChevronRight aria-hidden="true" className="h-5 w-5 text-ink-muted" />}
          <span className="font-wide text-xl font-semibold text-ink">Location Planner</span>
          <span className="text-sm text-ink-muted">{summary}</span>
        </button>
      </h2>

      {open && (
        <div id={panelId} className="space-y-5 border-t border-line px-5 py-4">
          <p className="max-w-prose text-sm text-ink-muted">
            The cheapest shop for each part. For the fewest stops, use Find fewest shops in the cart.
          </p>
          {groups.map((g) => (
            <div key={`${g.shop_name}|${g.location_label}`} className="space-y-2">
              <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 text-base font-semibold text-ink">
                <span>
                  {g.shop_name || 'Unknown shop'}
                  {g.location_label && <span className="font-normal text-ink-muted">, {g.location_label}</span>}
                </span>
                <span className="text-sm font-normal text-ink-muted">{aUEC(g.subtotal)}</span>
              </h3>
              <ul className="divide-y divide-line border-l-2 border-line pl-4">
                {g.items.map((item) => (
                  <li key={item.name} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2 text-sm">
                    <span className="text-ink">{withQty(item)}</span>
                    <span className="text-ink-muted">
                      {item.qty > 1 ? `${aUEC(item.unit_price)} each, ${aUEC(item.line_total)}` : aUEC(item.line_total)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {lootOnly.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-base font-semibold text-ink">Not sold in shops</h3>
              <p className="text-sm text-ink-muted">Fitted to the ship as standard, or found as loot.</p>
              <ul className="divide-y divide-line border-l-2 border-line pl-4">
                {lootOnly.map((item) => (
                  <li key={item.name} className="py-2 text-sm text-ink">{withQty(item)}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
