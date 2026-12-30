import { useEffect, useMemo, useRef } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { ExternalLink, Ruler } from 'lucide-react'
import { useSalvageableShips, useShips } from '../hooks/useAPI'
import { renderUrl } from '../lib/renders'
import { TOOLS } from '../components/CommunityTools'
import PageHeader from '../ui/PageHeader'
import SearchField from '../ui/SearchField'
import FilterBar from '../ui/FilterBar'
import Select from '../ui/Select'
import Segmented from '../ui/Segmented'
import Toggle from '../ui/Toggle'
import Button from '../ui/Button'
import IconButton from '../ui/IconButton'
import Stage from '../ui/Stage'
import KeyNumbers from '../ui/KeyNumbers'
import Tile from '../ui/Tile'
import ListRow from '../ui/ListRow'
import Pagination from '../ui/Pagination'
import EmptyState from '../ui/EmptyState'
import ErrorState from '../ui/ErrorState'
import LoadingState from '../ui/LoadingState'
import { focusRing } from '../ui/focusRing'
import { lineUpNumbers } from '../ui/showroomNumbers'
import SizeLineup from './Ships/SizeLineup'
import {
  FILTER_KEYS, baseImages, featuredShip, filterAndSort, hasActiveFilters, optionsFor,
  readable, salvageLabel, salvageTypes, salvageableTarget, shipImage, shipNumbers,
} from './shipDatabase'

const PAGE_SIZE = 30
// The most ships the size line-up draws at once; picking another drops the oldest.
const MAX_COMPARE = 8
// A ship's price is its pledge or, for ships not sold for money, its in-game
// price: one slot, so the tiles and rows line up.
const SHIP_SLOTS = { alike: [['Pledge', 'In game']], where: 'Ships' }

const SORTS = [
  { value: 'name', label: 'Name' },
  { value: 'price', label: 'Price' },
  { value: 'cargo', label: 'Cargo' },
]
const ORDERS = [
  { value: 'asc', label: 'Ascending' },
  { value: 'desc', label: 'Descending' },
]
const VIEWS = [
  { value: 'tiles', label: 'Tiles' },
  { value: 'rows', label: 'Rows' },
]

// /salvageable is now a filter on this page.
export function SalvageableRedirect() {
  const { search } = useLocation()
  return <Navigate replace to={salvageableTarget(search)} />
}

export default function ShipDB() {
  const [params, setParams] = useSearchParams()
  const f = {
    q: params.get('q') || '',
    mfr: params.get('mfr') || 'all',
    size: params.get('size') || 'all',
    cls: params.get('class') || 'all',
    status: params.get('status') || 'all',
    salvageable: params.get('salvageable') === '1',
    variant: params.get('variant') || 'all',
    sort: params.get('sort') || 'name',
    dir: params.get('dir') === 'desc' ? 'desc' : 'asc',
  }
  const view = params.get('view') === 'rows' ? 'rows' : 'tiles'
  const page = Math.max(1, parseInt(params.get('page') || '1', 10) || 1)
  const compareSlugs = (params.get('cmp') || '').split(',').filter(Boolean)

  const ships = useShips()
  const salvage = useSalvageableShips({ skip: !f.salvageable })

  // Each filter, sort or view change is its own history entry, so a back
  // step undoes it. Typing and the size line-up replace the entry instead.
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
  const clearFilters = () => update(Object.fromEntries(FILTER_KEYS.map((k) => [k, null])))
  const setCompare = (slugs) => update({ cmp: slugs.join(',') }, { replace: true, keepPage: true })
  const toggleCompare = (slug) => setCompare(
    compareSlugs.includes(slug) ? compareSlugs.filter((s) => s !== slug) : [...compareSlugs, slug].slice(-MAX_COMPARE),
  )

  const all = ships.data
  const salvageMap = useMemo(() => salvageTypes(salvage.data), [salvage.data])
  const bases = useMemo(() => baseImages(all), [all])
  // A few hundred ships: filtering and sorting on each render is cheap.
  const filtered = filterAndSort(all, f, salvageMap)
  const featured = useMemo(() => featuredShip(all), [all])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const shown = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  // Back to the top after a page change, not on first load.
  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return }
    window.scrollTo(0, 0)
  }, [page])

  if (ships.loading || (f.salvageable && salvage.loading)) {
    return <LoadingState shape="grid" label="Loading ships" />
  }
  if (ships.error) {
    return <ErrorState title="The ship list didn't load" description="Check your connection, then try again." onRetry={ships.refetch} />
  }
  if (f.salvageable && salvage.error) {
    return <ErrorState title="Salvage data didn't load" description="Check your connection, then try again." onRetry={salvage.refetch} />
  }

  const activeCount = FILTER_KEYS.filter((k) => k !== 'q' && params.get(k) && params.get(k) !== 'all').length
  const showFeatured = featured && page === 1 && !hasActiveFilters(params)
  const compareShips = compareSlugs.map((slug) => all?.find((s) => s.slug === slug)).filter(Boolean)
  const variantOptions = [
    { value: 'all', label: 'Any salvage type' },
    ...[...new Set([...salvageMap.values()].flat())].sort().map((v) => ({ value: v, label: salvageLabel(v) })),
  ]

  const filters = (
    <>
      <Select label="Maker" value={f.mfr} onChange={(v) => update({ mfr: v })} options={optionsFor(all, 'manufacturer_name', 'All makers')} />
      <Select label="Class" value={f.cls} onChange={(v) => update({ class: v })} options={optionsFor(all, 'classification', 'All classes', readable)} />
      <Select label="Size" value={f.size} onChange={(v) => update({ size: v })} options={optionsFor(all, 'size_label', 'All sizes', readable)} />
      <Select label="Status" value={f.status} onChange={(v) => update({ status: v })} options={optionsFor(all, 'production_status', 'All statuses', readable)} />
      <Toggle label="Salvageable only" checked={f.salvageable} onChange={(on) => update({ salvageable: on ? '1' : null, variant: null })} />
      {f.salvageable && (
        <Select label="Salvage type" value={f.variant} onChange={(v) => update({ variant: v })} options={variantOptions} />
      )}
    </>
  )
  const sort = (
    <>
      <Select label="Sort by" value={f.sort} onChange={(v) => update({ sort: v === 'name' ? null : v })} options={SORTS} />
      <Segmented label="Order" options={ORDERS} value={f.dir} onChange={(v) => update({ dir: v === 'asc' ? null : v })} />
    </>
  )

  const linkFor = (ship) => `/ships/${ship.slug}${f.salvageable ? '?tab=salvage' : ''}`

  return (
    <div className="space-y-8">
      <PageHeader title="Ship Database" description={`${all?.length ?? 0} ships synced from SC Wiki.`} />

      {showFeatured && <Featured ship={featured} />}

      <div className="space-y-4">
        <SearchField label="Search ships" placeholder="Search ships, makers, roles" value={f.q} onChange={(v) => update({ q: v }, { replace: true })} className="max-w-md" />
        <FilterBar filters={filters} sort={sort} activeCount={activeCount} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-muted">{filtered.length === 1 ? '1 ship' : `${filtered.length} ships`}</p>
          <Segmented label="View" options={VIEWS} value={view} onChange={(v) => update({ view: v === 'tiles' ? null : v }, { keepPage: true })} />
        </div>
      </div>

      {compareShips.length > 0 && (
        <section data-testid="size-compare" aria-labelledby="compare-heading" className="space-y-4 rounded-2xl border border-line bg-surface-card p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="compare-heading" className="font-wide text-lg font-semibold text-ink">Compare sizes</h2>
            <Button variant="secondary" onClick={() => setCompare([])}>Clear</Button>
          </div>
          <SizeLineup ships={compareShips} />
        </section>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          title="No ships match"
          description="Try a different search, or clear the filters to see every ship."
          action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
        />
      ) : (
        <ul
          aria-label="Ships"
          data-view={view}
          className={view === 'tiles' ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' : 'space-y-3'}
        >
          {lineUpNumbers(shown.map((ship) => ({ ship, numbers: shipNumbers(ship) })), SHIP_SLOTS).map(({ ship, numbers }) => {
            const picked = compareSlugs.includes(ship.slug)
            const props = {
              to: linkFor(ship),
              src: shipImage(ship, bases.get(ship.slug)),
              name: ship.name,
              maker: ship.manufacturer_name,
              numbers,
            }
            return (
              <li key={ship.slug} className="relative">
                {view === 'tiles' ? <Tile {...props} className="h-full" /> : <ListRow {...props} className="pr-16" />}
                {/* A sibling of the link, not inside it: a button cannot sit in a link. */}
                <IconButton
                  label={`Compare size: ${ship.name}`}
                  icon={Ruler}
                  aria-pressed={picked}
                  onClick={() => toggleCompare(ship.slug)}
                  className={`absolute border ${view === 'tiles' ? 'right-5 top-5' : 'right-3 top-1/2 -translate-y-1/2'} ${picked ? 'border-ink bg-ink text-surface-page hover:bg-ink' : 'border-line bg-surface-card'}`}
                />
              </li>
            )
          })}
        </ul>
      )}

      <Pagination page={Math.min(page, pageCount)} pageCount={pageCount} onChange={(p) => update({ page: p === 1 ? null : String(p) }, { keepPage: true })} />

      <CommunityTools />
    </div>
  )
}

// Today's ship: a large render with its name and key numbers.
function Featured({ ship }) {
  return (
    <section aria-label="Featured ship">
      <Link
        to={`/ships/${ship.slug}`}
        className={`grid items-center gap-6 rounded-2xl border border-line bg-surface-card p-4 text-ink transition-colors hover:bg-surface-raised md:grid-cols-5 md:p-6 ${focusRing}`}
      >
        <Stage src={renderUrl(ship.render, 2048)} name={ship.name} priority className="aspect-[16/9] w-full md:order-2 md:col-span-3" />
        <div className="space-y-4 md:col-span-2">
          <div className="space-y-2">
            <p className="text-sm text-ink-muted">Featured today</p>
            <h2 className="font-wide text-3xl font-semibold md:text-4xl">{ship.name}</h2>
            {ship.manufacturer_name && <p className="text-base text-ink-muted">{ship.manufacturer_name}</p>}
          </div>
          {ship.focus && <p className="text-base">{ship.focus}</p>}
          <KeyNumbers items={shipNumbers(ship)} size="lg" />
        </div>
      </Link>
    </section>
  )
}

function CommunityTools() {
  return (
    <section aria-labelledby="community-tools" className="space-y-3">
      <h2 id="community-tools" className="font-wide text-lg font-semibold text-ink">Community tools</h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {TOOLS.map((tool) => (
          <li key={tool.name}>
            <a
              href={tool.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex items-start gap-3 rounded-xl border border-line bg-surface-card p-4 text-ink transition-colors hover:bg-surface-raised ${focusRing}`}
            >
              <img src={tool.logo} alt="" className="mt-0.5 h-8 w-8 shrink-0 rounded" />
              <span className="space-y-1">
                <span className="flex items-center gap-2 text-base font-medium">
                  {tool.name}
                  <ExternalLink aria-hidden="true" className="h-4 w-4 text-ink-muted" />
                  <span className="sr-only">(opens in a new tab)</span>
                </span>
                <span className="block text-sm text-ink-muted">{tool.description}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
