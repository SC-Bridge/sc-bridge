import { useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useOrgFleet } from '../../hooks/useAPI'
import { renderUrl } from '../../lib/renders'
import Segmented from '../../ui/Segmented'
import Stage from '../../ui/Stage'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import LinkButton from '../../ui/LinkButton'
import { focusRing } from '../../ui/focusRing'
import { lineUpNumbers } from '../../ui/showroomNumbers'
import FleetLineup from '../FleetTable/FleetLineup'
import { fleetFacts, foldedFleet, plural, readView, usableShips } from './orgProfileFacts'

// The org's combined fleet: every ship its members share with the org, as the
// to-scale line-up or a list with copies folded into one row.

const VIEWS = [
  { value: 'lineup', label: 'Line-up' },
  { value: 'list', label: 'List' },
]

// facts: the list's lined-up facts (lineUpNumbers), so every row puts each
// fact in the same cell.
function FleetRow({ row, facts }) {
  const s = row.ship
  const src = renderUrl(s.render, 512) || s.image_url
  return (
    <li className="flex flex-wrap items-start gap-4 rounded-2xl border border-line bg-surface-card p-4">
      {src
        ? <Stage src={src} name={s.vehicle_name} compact className="h-28 w-full shrink-0 rounded-xl p-1 sm:h-20 sm:w-32" imgClassName="drop-shadow-md" />
        : <div aria-hidden="true" className="studio-floor hidden h-20 w-32 shrink-0 rounded-xl sm:block" />}
      <div className="min-w-0 flex-1 basis-48 space-y-1">
        <h3 className="font-wide text-lg font-semibold">
          <Link to={`/ships/${s.vehicle_slug}`} className={`rounded text-ink hover:underline ${focusRing}`}>{s.vehicle_name}</Link>
          {row.count > 1 && <span className="text-ink-muted"> × {row.count}</span>}
        </h3>
        {s.manufacturer_name && <p className="text-sm text-ink-muted">{s.manufacturer_name}</p>}
        {row.owners.length > 0 && <p className="text-sm text-ink-muted">{row.count > 1 ? 'Flown by' : 'Owned by'} {row.owners.join(', ')}</p>}
      </div>
      {facts.length > 0 && (
        <dl className="grid w-full grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4 lg:w-[36rem]">
          {facts.map((f) => (
            <div key={f.label} className="min-w-0">
              <dt className="text-sm text-ink-muted">{f.label}</dt>
              <dd className="break-words text-base text-ink">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  )
}

export default function OrgFleet({ slug, orgName, canManage }) {
  const { data, loading, error, refetch } = useOrgFleet(slug)
  const [params, setParams] = useSearchParams()
  const ships = useMemo(() => usableShips(data?.fleet), [data])
  const rows = useMemo(() => foldedFleet(ships), [ships])

  useEffect(() => {
    if (error) console.error('Org fleet did not load', error)
  }, [error])

  if (loading) return <LoadingState label="Loading the org's fleet" />
  if (error) return <ErrorState title="The org's fleet didn't load" description="Check your connection and try again." onRetry={refetch} />
  if (ships.length === 0) {
    return (
      <EmptyState
        title="No ships shared with this org yet"
        description="Every ship starts private. Set a ship's org visibility to Org on your Fleet page to share it with the members."
        action={<LinkButton to="/fleet">Open your fleet</LinkButton>}
      />
    )
  }

  const view = readView(params, ships)
  const setView = (v) => setParams((prev) => {
    const next = new URLSearchParams(prev)
    next.set('view', v)
    return next
  }, { replace: true })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-base text-ink-muted">{plural(ships.length, 'ship')} shared by the members, {plural(rows.length, 'kind')} of ship.</p>
        <Segmented label="Show the fleet as" options={VIEWS} value={view} onChange={setView} />
      </div>
      {view === 'lineup' ? (
        <FleetLineup ships={ships} label={`${orgName}'s fleet to scale`} />
      ) : (
        <ul aria-label="Ships" className="space-y-3">
          {lineUpNumbers(rows.map((r) => ({ r, numbers: fleetFacts(r, canManage) })), { where: 'Org fleet' })
            .map(({ r, numbers }) => <FleetRow key={r.key} row={r} facts={numbers} />)}
        </ul>
      )}
    </div>
  )
}
