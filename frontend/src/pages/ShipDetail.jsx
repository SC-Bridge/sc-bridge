import { useCallback, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useShip, useWeaponRacks, useSuitLockers, useFleet, useFleetEntryUpgrades, useShipModules, useStatus, useRsiAccounts } from '../hooks/useAPI'
import { useSession } from '../lib/auth-client'
import { maxCargo } from '../lib/moduleCargo'
import AccountMarker from '../components/AccountMarker'
import RenderViewer from '../components/RenderViewer'
import { CargoTile } from '../components/ModularCargo'
import PersonalInventoryTile from '../components/PersonalInventoryTile'
import { StoragePanel } from './Ships/StorageBreakdown'
import HullPanel from './Ships/HullPanel'
import { ComponentsTab, WeaponsTab, PaintsTab, SalvageTab } from './ShipDetail/legacyTabs'
import { heroImage, keyNumbers, overviewFacts, priceFacts, performanceGroups, hasFacts } from './ShipDetail/shipFacts'
import { readable } from './shipDatabase'
import Breadcrumb from '../ui/Breadcrumb'
import DetailLayout from '../ui/DetailLayout'
import Tabs from '../ui/Tabs'
import FactList from '../ui/FactList'
import LinkButton from '../ui/LinkButton'
import EmptyState from '../ui/EmptyState'
import ErrorState from '../ui/ErrorState'
import LoadingState from '../ui/LoadingState'

// Ship detail (UX overhaul plan 16). The frame, Overview, Performance and
// Interior are rebuilt; Components, Weapons, Paints and Salvage still render
// their old look from ShipDetail/legacyTabs.jsx until plan 16b.

const TAB_IDS = ['overview', 'components', 'weapons', 'interior', 'performance', 'paints', 'salvage']
const card = 'rounded-xl border border-line bg-surface-card p-5'

function Card({ title, children, className = '' }) {
  return (
    <section aria-label={title} className={`${card} space-y-4 ${className}`}>
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      {children}
    </section>
  )
}

// ─── Your pledge ───────────────────────────────────────────────────────────

const money = (cents) => `$${(cents / 100).toLocaleString('en-US', { maximumFractionDigits: 0 })}`

function monthYear(parsed, raw) {
  if (parsed) return new Date(parsed).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
  return raw || null
}

function CCUHistory({ fleetEntryId }) {
  const { data, loading } = useFleetEntryUpgrades(fleetEntryId)
  if (loading || !data?.pledge || !data?.upgrades?.length) return null
  const { pledge, upgrades } = data
  const steps = [
    { name: pledge.name, note: 'Base pledge', value: pledge.value_cents ? money(pledge.value_cents) : pledge.value, date: monthYear(pledge.pledge_date_parsed, null) },
    ...upgrades.map((u) => ({
      name: u.upgrade_name,
      value: u.new_value_cents ? money(u.new_value_cents) : null,
      date: monthYear(u.applied_at_parsed, null),
    })),
  ]
  return (
    <Card title="Upgrade history">
      <ol className="space-y-3 border-l border-line pl-4">
        {steps.map((s, i) => (
          <li key={i} className="flex items-baseline justify-between gap-4">
            <div>
              <p className={`text-base ${i === steps.length - 1 ? 'font-semibold text-ink' : 'text-ink'}`}>{s.name}</p>
              {s.note && <p className="text-sm text-ink-muted">{s.note}</p>}
            </div>
            <div className="shrink-0 text-right">
              {s.value && <p className="text-base text-ink">{s.value}</p>}
              {s.date && <p className="text-sm text-ink-muted">{s.date}</p>}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  )
}

export function PledgeSection({ ship }) {
  const { data: fleet } = useFleet()
  const { data: appStatus } = useStatus()
  const { data: rsiAccountsData } = useRsiAccounts({ skip: !appStatus?.features?.multiAccount })
  const entries = (fleet || []).filter((v) => v.vehicle_slug === ship.slug)
  if (entries.length === 0) return null

  return (
    <div className="space-y-4">
      {entries.map((entry) => (
        <div key={entry.id} className="space-y-4">
          <section aria-label="Your pledge" className={`${card} space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-ink">Your pledge</h2>
              <AccountMarker rsiAccountId={entry.rsi_account_id} accounts={rsiAccountsData?.accounts} variant="cell" />
            </div>
            <FactList items={[
              { label: 'Pledge', value: entry.pledge_name || null },
              { label: 'Current value', value: entry.current_value_cents > 0 ? money(entry.current_value_cents) : null },
              { label: 'Date', value: entry.pledge_date || null },
              { label: 'Ship name', value: entry.custom_name || null },
            ]} />
          </section>
          <CCUHistory fleetEntryId={entry.id} />
        </div>
      ))}
    </div>
  )
}

// ─── Tabs ───────────────────────────────────────────────────────────────────

function OverviewTab({ ship, isAuthed }) {
  const { data: modules } = useShipModules(ship.slug)
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card title="Ship data">
          <FactList items={overviewFacts(ship)} />
        </Card>
        <StoragePanel ship={ship} modules={modules} />
        <HullPanel ship={ship} />
        {ship.description && (
          <Card title="Description">
            <p className="max-w-prose whitespace-pre-line text-base text-ink-muted">{ship.description.replace(/\\n/g, '\n')}</p>
          </Card>
        )}
      </div>
      <div className="space-y-6">
        <Card title="Price and availability">
          <FactList items={priceFacts(ship)} />
        </Card>
        {isAuthed && <PledgeSection ship={ship} />}
      </div>
    </div>
  )
}

function PerformanceTab({ ship }) {
  const groups = performanceGroups(ship)
  if (!hasFacts(groups)) {
    return <EmptyState title="No performance data yet" description="The game data has no speed, handling or signature figures for this ship." />
  }
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {groups.map((g) => (
        <FactList key={g.title} title={g.title} items={g.items} className={hasFacts([g]) ? card : ''} />
      ))}
    </div>
  )
}

function InteriorTab({ ship }) {
  const { data: allRacks, loading: racksLoading } = useWeaponRacks()
  const { data: allLockers, loading: lockersLoading } = useSuitLockers()
  const { data: modules } = useShipModules(ship.slug)
  if (racksLoading || lockersLoading) return <LoadingState shape="list" label="Loading interior" />

  const racks = (allRacks || []).filter((r) => r.vehicle_slug === ship.slug)
  const lockers = (allLockers || []).filter((l) => l.vehicle_slug === ship.slug)
  // Modular hulls (Retaliator) have no grid of their own: the tile still
  // shows, with a dash and what the cargo modules add.
  const hasCargoGrid = maxCargo(ship.cargo, modules) != null
  const hasPersonal = ship.vehicle_inventory > 0
  if (!hasCargoGrid && !hasPersonal && racks.length === 0 && lockers.length === 0) {
    return <EmptyState title="No interior data yet" description="The game data lists no cargo grid, personal storage, weapon racks or suit lockers for this ship." />
  }

  const sum = (key) => racks.reduce((total, r) => total + (r[key] || 0), 0)
  return (
    <div className="space-y-6">
      {(hasCargoGrid || hasPersonal) && (
        <Card title="Storage">
          <div className="grid gap-4 sm:grid-cols-2">
            {hasCargoGrid && <CargoTile hull={ship.cargo} modules={modules} />}
            <PersonalInventoryTile scu={ship.vehicle_inventory} />
          </div>
        </Card>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        {racks.length > 0 && (
          <Card title="Weapon racks">
            <FactList items={[
              { label: 'Racks', value: String(racks.length) },
              { label: 'Weapon slots', value: String(sum('total_ports')) },
              { label: 'Rifle slots (size 2–4)', value: sum('rifle_ports') > 0 ? String(sum('rifle_ports')) : null },
              { label: 'Pistol slots (size 0–1)', value: sum('pistol_ports') > 0 ? String(sum('pistol_ports')) : null },
            ]} />
            <ul className="divide-y divide-line">
              {racks.map((rack) => (
                <li key={rack.id} className="py-3">
                  <p className="text-base text-ink">{rack.rack_label}</p>
                  <p className="text-sm text-ink-muted">
                    {[`${rack.total_ports} slots`, rack.rifle_ports > 0 && `${rack.rifle_ports} rifle`, rack.pistol_ports > 0 && `${rack.pistol_ports} pistol`, `size ${rack.min_size}–${rack.max_size}`].filter(Boolean).join(', ')}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {lockers.length > 0 && (
          <Card title="Suit lockers">
            <FactList items={[{ label: 'Lockers', value: String(lockers.length) }]} />
            <ul className="divide-y divide-line">
              {lockers.map((locker) => (
                <li key={locker.id} className="py-3 text-base text-ink">{locker.locker_label}</li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  )
}

// ─── Page ───────────────────────────────────────────────────────────────────

function Related({ ship }) {
  const rsi = ship.pledge_url?.startsWith('https://') ? ship.pledge_url : null
  return (
    <nav aria-label="Related" className="flex flex-wrap gap-2">
      <LinkButton to={`/paints?ship=${encodeURIComponent(ship.slug)}`}>Paints</LinkButton>
      <LinkButton to={`/loadout/${encodeURIComponent(ship.slug)}`}>Loadout</LinkButton>
      {ship.price_auec > 0 && <LinkButton to="/shops?type=ships">In-game ship shops</LinkButton>}
      {rsi && <LinkButton href={rsi}>RSI pledge store</LinkButton>}
    </nav>
  )
}

const crumbs = (name) => [{ label: 'Ship Database', to: '/ships' }, { label: name }]

export default function ShipDetail() {
  const { slug } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const activeTab = TAB_IDS.includes(tabParam) ? tabParam : 'overview'
  const setActiveTab = useCallback((t) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (t === 'overview') next.delete('tab')
      else next.set('tab', t)
      return next
    }, { replace: true })
  }, [setSearchParams])
  const { data: ship, loading, error, errorStatus, refetch } = useShip(slug)
  const { data: session } = useSession()
  const isAuthed = !!session?.user
  // A link with ?render=<variant> opens the large view with that variant selected.
  const [viewerOpen, setViewerOpen] = useState(() => searchParams.has('render'))

  if (loading) return <LoadingState shape="detail" label="Loading ship" />
  if ((error && errorStatus === 404) || (!error && !ship)) {
    return (
      <EmptyState
        title="Ship not found"
        description="There is no ship at this address. It may have been renamed or removed."
        action={<LinkButton to="/ships">Ship Database</LinkButton>}
      />
    )
  }
  if (error) {
    return <ErrorState title="Couldn't load this ship" description="Check your connection, then try again." onRetry={refetch} />
  }

  const canView = Boolean(ship.render && ship.class_name)
  const tabs = [
    { id: 'overview', label: 'Overview', content: <OverviewTab ship={ship} isAuthed={isAuthed} /> },
    { id: 'components', label: 'Components', content: <ComponentsTab slug={slug} /> },
    { id: 'weapons', label: 'Weapons', content: <WeaponsTab slug={slug} /> },
    { id: 'interior', label: 'Interior', content: <InteriorTab ship={ship} /> },
    { id: 'performance', label: 'Performance', content: <PerformanceTab ship={ship} /> },
    { id: 'paints', label: 'Paints', content: <PaintsTab slug={slug} isAuthed={isAuthed} shipImage={ship.image_url_medium || ship.image_url} /> },
    { id: 'salvage', label: 'Salvage', content: <SalvageTab slug={slug} /> },
  ]

  return (
    <div className="space-y-8">
      <Breadcrumb items={crumbs(ship.name)} />
      <section aria-label="Ship summary">
        <DetailLayout
          src={heroImage(ship)}
          name={ship.name}
          maker={ship.manufacturer_name}
          numbers={keyNumbers(ship)}
          onOpen={canView ? () => setViewerOpen(true) : undefined}
          openLabel="Open large view"
        >
          <p className="flex flex-wrap gap-x-3 text-base text-ink-muted">
            {ship.size_label && <span>{readable(ship.size_label)}</span>}
            {ship.production_status && <span>{readable(ship.production_status)}</span>}
          </p>
          <Related ship={ship} />
        </DetailLayout>
      </section>
      {viewerOpen && canView && (
        <RenderViewer kind="vehicle" itemKey={ship.class_name.toLowerCase()} title={ship.name} onClose={() => setViewerOpen(false)} />
      )}
      <Tabs label="Ship details" tabs={tabs} value={activeTab} onChange={setActiveTab} />
    </div>
  )
}
