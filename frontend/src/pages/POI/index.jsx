// /poi, Locations (UX overhaul plan 29): where loot drops, which shops stock
// what, and which NPC factions carry loot. Every filter is in the address:
// section (containers, shops, npcs), q, group (location type), system,
// shoptype, view (rows) and page.
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLootLocations, useAPI } from '../../hooks/useAPI'
import PageHeader from '../../ui/PageHeader'
import Tabs from '../../ui/Tabs'
import SearchField from '../../ui/SearchField'
import FilterBar from '../../ui/FilterBar'
import Select from '../../ui/Select'
import Segmented from '../../ui/Segmented'
import Tile from '../../ui/Tile'
import { lineUpNumbers } from '../../ui/showroomNumbers'
import ListRow from '../../ui/ListRow'
import Pagination from '../../ui/Pagination'
import Button from '../../ui/Button'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import { focusRing } from '../../ui/focusRing'
import ShopStockDialog from './ShopStockDialog'
import {
  SECTIONS, LOCATION_TYPES, SYSTEMS, lootLocations, filterLocations, locationPlace, findsNote,
  lootFactions, shopRows, filterShops, shopTypeLabel, plural,
} from './locationsList'

const PAGE_SIZE = 24
const VIEWS = [
  { value: 'tiles', label: 'Tiles' },
  { value: 'rows', label: 'Rows' },
]
const SYSTEM_OPTIONS = [{ value: 'all', label: 'Any system' }, ...SYSTEMS]
const TYPE_OPTIONS = [{ value: 'all', label: 'Any type' }, ...LOCATION_TYPES.map(({ value, label }) => ({ value, label }))]
const FILTER_KEYS = ['q', 'group', 'system', 'shoptype']

function usePageParams() {
  const [params, setParams] = useSearchParams()
  const section = SECTIONS.includes(params.get('section')) ? params.get('section') : 'containers'
  const f = {
    q: params.get('q') || '',
    group: params.get('group') || 'all',
    system: params.get('system') || 'all',
    shoptype: params.get('shoptype') || 'all',
  }
  const view = params.get('view') === 'rows' ? 'rows' : 'tiles'
  const page = Math.max(1, parseInt(params.get('page') || '1', 10) || 1)

  // Each change is its own history entry; typing replaces it.
  function update(changes, { replace = false, keepPage = false } = {}) {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(changes)) {
        if (v === null || v === '' || v === 'all') next.delete(k)
        else next.set(k, v)
      }
      if (!keepPage) next.delete('page')
      return next
    }, { replace })
  }
  // A new tab starts unfiltered; the view stays.
  function setSection(s) {
    setParams((prev) => {
      const next = new URLSearchParams()
      if (s !== 'containers') next.set('section', s)
      if (prev.get('view')) next.set('view', prev.get('view'))
      return next
    })
  }
  const clearFilters = () => update(Object.fromEntries(FILTER_KEYS.map((k) => [k, null])))
  const activeCount = FILTER_KEYS.filter((k) => k !== 'q' && f[k] !== 'all').length
  return { section, f, view, page, update, setSection, clearFilters, activeCount }
}

// Back to the top after a page change, not on first load.
function useTopOnPage(page) {
  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return }
    window.scrollTo?.(0, 0)
  }, [page])
}

function paged(list, page) {
  const pageCount = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
  const current = Math.min(page, pageCount)
  return { pageCount, current, shown: list.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE) }
}

function Gallery({ label, view, items }) {
  return (
    <ul aria-label={label} data-view={view} className={view === 'tiles' ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' : 'space-y-3'}>
      {lineUpNumbers(items, { where: label }).map(({ key, ...props }) => (
        <li key={key}>
          {view === 'tiles' ? <Tile {...props} stage={false} className="h-full" /> : <ListRow {...props} stage={false} />}
        </li>
      ))}
    </ul>
  )
}

function ViewSwitch({ view, update }) {
  return <Segmented label="View" options={VIEWS} value={view} onChange={(v) => update({ view: v === 'tiles' ? null : v }, { keepPage: true })} />
}

function Count({ children, view, update }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-ink-muted">{children}</p>
      {view && <ViewSwitch view={view} update={update} />}
    </div>
  )
}

function LootTab({ containers, p }) {
  const { f, view, page, update, clearFilters, activeCount } = p
  const all = lootLocations(containers)
  const list = filterLocations(all, { q: f.q, type: f.group, system: f.system })
  const { pageCount, current, shown } = paged(list, page)
  const anySystem = f.system !== 'all' ? list.filter((e) => !e.system).length : 0

  const filters = (
    <>
      <Select label="Type" value={f.group} onChange={(v) => update({ group: v })} options={TYPE_OPTIONS} />
      <Select label="System" value={f.system} onChange={(v) => update({ system: v })} options={SYSTEM_OPTIONS} />
    </>
  )
  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <SearchField label="Search locations" value={f.q} onChange={(v) => update({ q: v }, { replace: true })} className="max-w-md" />
        <FilterBar filters={filters} activeCount={activeCount} />
        <Count view={view} update={update}>{plural(list.length, 'location')}</Count>
        {anySystem > 0 && (
          <p className="max-w-prose text-sm text-ink-muted">
            {anySystem === 1 ? '1 location that can be in any system is listed too.' : `${anySystem} locations that can be in any system are listed too.`}
          </p>
        )}
      </div>
      {list.length === 0 ? (
        <EmptyState
          title="No location matches"
          description="Try a different search, or clear the filters to see every location."
          action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
        />
      ) : (
        <Gallery
          label="Loot locations"
          view={view}
          items={shown.map((e) => ({
            key: e.key, to: e.to, name: e.name, maker: locationPlace(e), note: findsNote(e.best),
            numbers: [{ label: 'Items', value: e.items.toLocaleString() }],
          }))}
        />
      )}
      <Pagination page={current} pageCount={pageCount} onChange={(n) => update({ page: n === 1 ? null : String(n) }, { keepPage: true })} label="Pages of locations" />
    </div>
  )
}

function FactionsTab({ npcs, p }) {
  const { f, view, page, update, clearFilters } = p
  const list = lootFactions(npcs, f.q)
  const { pageCount, current, shown } = paged(list, page)
  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <SearchField label="Search factions" value={f.q} onChange={(v) => update({ q: v }, { replace: true })} className="max-w-md" />
        <Count view={view} update={update}>{plural(list.length, 'faction')}</Count>
      </div>
      {list.length === 0 ? (
        <EmptyState
          title="No faction matches"
          description="Check the spelling, or clear the search to see every faction."
          action={<Button variant="secondary" onClick={clearFilters}>Clear search</Button>}
        />
      ) : (
        <Gallery
          label="NPC factions"
          view={view}
          items={shown.map((n) => ({
            key: n.key, to: n.to, name: n.name, maker: 'NPC faction', note: findsNote(n.best),
            numbers: [{ label: 'Items', value: n.items.toLocaleString() }],
          }))}
        />
      )}
      <Pagination page={current} pageCount={pageCount} onChange={(n) => update({ page: n === 1 ? null : String(n) }, { keepPage: true })} label="Pages of factions" />
    </div>
  )
}

function ShopsTab({ p }) {
  const { f, page, update, clearFilters, activeCount } = p
  const { data, loading, error, refetch } = useAPI('/gamedata/shops')
  const [open, setOpen] = useState(null)

  if (error && !data) {
    if (typeof error === 'string' || error instanceof Error) console.error('[locations] shops failed', error)
    return <ErrorState title="The shop list didn't load" description="Check your connection, then try again." onRetry={refetch} />
  }
  if (loading || !data) return <LoadingState label="Loading shops" />

  const rows = shopRows(data)
  const list = filterShops(rows, { q: f.q, system: f.system, shopType: f.shoptype })
  const { pageCount, current, shown } = paged(list, page)
  const types = [...new Set(rows.map((r) => r.type).filter(Boolean))]
    .map((t) => ({ value: t, label: shopTypeLabel(t) }))
    .sort((a, b) => a.label.localeCompare(b.label))

  const filters = (
    <>
      <Select label="System" value={f.system} onChange={(v) => update({ system: v })} options={SYSTEM_OPTIONS} />
      <Select label="Shop type" value={f.shoptype} onChange={(v) => update({ shoptype: v })} options={[{ value: 'all', label: 'Any type' }, ...types]} />
    </>
  )
  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <SearchField label="Search shops" placeholder="Search shops or places" value={f.q} onChange={(v) => update({ q: v }, { replace: true })} className="max-w-md" />
        <FilterBar filters={filters} activeCount={activeCount} />
        <Count>{plural(list.length, 'shop')}. Open one to see what it stocks.</Count>
      </div>
      {list.length === 0 ? (
        <EmptyState
          title="No shop matches"
          description="Try a different search, or clear the filters to see every shop."
          action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
        />
      ) : (
        <ul aria-label="Shops" className="divide-y divide-line rounded-xl border border-line bg-surface-card">
          {shown.map((s) => (
            <li key={s.key}>
              <button
                type="button"
                onClick={() => setOpen(s)}
                className={`flex min-h-11 w-full items-center gap-4 px-4 py-3 text-left transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-surface-raised ${focusRing}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-base font-semibold text-ink">{s.name}</span>
                  <span className="block break-words text-sm text-ink-muted">{s.place || 'Place not listed'}</span>
                </span>
                <span className="shrink-0 text-right text-sm text-ink-muted">
                  <span className="block">{shopTypeLabel(s.type)}</span>
                  <span className="block">{plural(s.items, 'item')}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={current} pageCount={pageCount} onChange={(n) => update({ page: n === 1 ? null : String(n) }, { keepPage: true })} label="Pages of shops" />
      {open && <ShopStockDialog shop={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

export default function LocationsList() {
  const { data, loading, error, refetch } = useLootLocations()
  const p = usePageParams()
  useTopOnPage(p.page)

  const header = (
    <PageHeader
      title="Locations"
      description="Where loot drops, which shops stock what, and which NPC factions carry loot."
    />
  )
  if (error && !data) {
    if (typeof error === 'string' || error instanceof Error) console.error('[locations] list failed', error)
    return (
      <div className="space-y-8">
        {header}
        <ErrorState title="The location list didn't load" description="Check your connection, then try again." onRetry={refetch} />
      </div>
    )
  }
  if (loading || !data) return <LoadingState shape="grid" label="Loading locations" />

  const tabs = [
    { id: 'containers', label: 'Loot locations', content: <LootTab containers={data.containers} p={p} /> },
    { id: 'shops', label: 'Shops', content: <ShopsTab p={p} /> },
    { id: 'npcs', label: 'NPC factions', content: <FactionsTab npcs={data.npcs} p={p} /> },
  ]
  return (
    <div className="space-y-8">
      {header}
      <Tabs label="What to list" tabs={tabs} value={p.section} onChange={p.setSection} />
    </div>
  )
}
