// Hull HP for the ship overview: the total over every structural part first,
// the hull (body) part beside it, then the per-part breakdown from the vehicle
// XML. Field meanings are in lib/hullHp.js.

import { useState } from 'react'
import { hullTotal, hullPartLabel, hullPartRows } from '../../lib/hullHp'
import Button from '../../ui/Button'

const COLLAPSED_ROWS = 12

function fmtHp(n) {
  return n.toLocaleString(undefined, { maximumFractionDigits: 2 })
}

export default function HullPanel({ ship }) {
  const [showAll, setShowAll] = useState(false)
  const total = hullTotal(ship)
  if (total == null) return null

  const showBody = ship.hull_hp_total != null && ship.hull_hp != null
  const rows = hullPartRows(ship.hull_parts)
  const visible = showAll ? rows : rows.slice(0, COLLAPSED_ROWS)

  return (
    <section aria-label="Hull" className="space-y-4 rounded-xl border border-line bg-surface-card p-5">
      <h2 className="text-lg font-semibold text-ink">Hull</h2>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg bg-surface-raised p-3">
            <div className="text-sm text-ink-muted">Total hull HP</div>
            <div className="font-wide text-xl font-semibold text-ink" data-testid="hull-total">{fmtHp(total)}</div>
          </div>
          {showBody && (
            <div className="rounded-lg bg-surface-raised p-3">
              <div className="text-sm text-ink-muted">Body (destroys ship)</div>
              <div className="font-wide text-xl font-semibold text-ink" data-testid="hull-body">{fmtHp(ship.hull_hp)}</div>
            </div>
          )}
        </div>

        {rows.length > 0 && (
          <div>
            <h3 className="mb-2 text-base font-semibold text-ink">Parts</h3>
            <ul className="space-y-0">
              {visible.map((p, i) => (
                <li
                  key={`${p.name}-${i}`}
                  data-testid="hull-part"
                  data-depth={p.depth}
                  className="flex items-center justify-between gap-3 border-b border-line py-2 text-sm"
                  style={{ paddingLeft: `${p.depth * 1}rem` }}
                >
                  <span className="text-ink">
                    {hullPartLabel(p.name, ship.class_name)}
                    {p.vital && (
                      <span className="ml-2 rounded border border-line px-2 py-0.5 text-sm text-ink-muted">
                        Destroys ship
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-ink-muted">{fmtHp(p.hp)}</span>
                </li>
              ))}
            </ul>
            {rows.length > COLLAPSED_ROWS && (
              <Button variant="quiet" className="mt-2" onClick={() => setShowAll(v => !v)}>
                {showAll ? 'Show fewer' : `Show all ${rows.length} parts`}
              </Button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
