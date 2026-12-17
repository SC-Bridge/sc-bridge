import { useShipSalvage, useShipLoadout } from '../../hooks/useAPI'
import { salvageLabel, readable } from '../shipDatabase'
import { COMPONENT_TYPES, WEAPON_TYPES, sizeOf } from './componentStats'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'

// Salvage tab of the ship detail page (UX overhaul plan 16b): where the ship
// turns up as a derelict, and the fitted parts that can be stripped from it.

const card = 'space-y-4 rounded-xl border border-line bg-surface-card p-5'

export default function SalvageTab({ slug }) {
  const { data: salvage, loading, error, errorStatus, refetch } = useShipSalvage(slug)
  const { data: loadout } = useShipLoadout(slug)

  if (loading) return <LoadingState shape="list" label="Loading salvage data" />
  if (error && errorStatus !== 404) {
    return <ErrorState title="Couldn't load salvage data" description="Check your connection, then try again." onRetry={refetch} />
  }
  if (!salvage?.variants?.length) {
    return <EmptyState title="No salvage data yet" description="This ship is not known to turn up as a derelict." />
  }

  const parts = (loadout || []).filter((r) => r.component_name && (COMPONENT_TYPES.has(r.port_type) || WEAPON_TYPES.has(r.port_type)))

  return (
    <div className="space-y-6">
      <section aria-label="Where to find it" className={card}>
        <h2 className="text-lg font-semibold text-ink">Where to find it</h2>
        <p className="max-w-prose text-base text-ink-muted">
          This ship can be found as a derelict in space. Parts from its stock loadout can be stripped with salvage tools.
        </p>
        <ul className="flex flex-wrap gap-2">
          {[...new Set(salvage.variants.map((v) => v.variant_type).filter(Boolean))].map((type) => (
            <li key={type} className="rounded-full border border-line px-4 py-2 text-sm text-ink">{salvageLabel(type)}</li>
          ))}
        </ul>
      </section>

      {parts.length > 0 && (
        <section aria-label="Salvageable components" className={card}>
          <h2 className="text-lg font-semibold text-ink">Salvageable components</h2>
          <ul aria-label="Salvageable components" className="divide-y divide-line">
            {parts.map((p) => (
              <li key={p.port_id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
                <span className="text-base text-ink">{p.component_name}</span>
                <span className="text-sm text-ink-muted">
                  {[p.port_type && readable(p.port_type), sizeOf(p) != null && `size ${sizeOf(p)}`, p.manufacturer_name].filter(Boolean).join(', ')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
