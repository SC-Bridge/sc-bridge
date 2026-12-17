import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Maximize2 } from 'lucide-react'
import { usePaints } from '../hooks/useAPI'
import RenderViewer from '../components/RenderViewer'
import PageHeader from '../ui/PageHeader'
import SearchField from '../ui/SearchField'
import FilterBar from '../ui/FilterBar'
import Select from '../ui/Select'
import Segmented from '../ui/Segmented'
import Button from '../ui/Button'
import IconButton from '../ui/IconButton'
import Tile from '../ui/Tile'
import ListRow from '../ui/ListRow'
import Pagination from '../ui/Pagination'
import EmptyState from '../ui/EmptyState'
import ErrorState from '../ui/ErrorState'
import LoadingState from '../ui/LoadingState'
import { paintPicture } from './Paints/paintImages'

// Paints as a Showroom gallery (UX overhaul plan 19): each paint's render on
// its first hull, filtered by ship. Address parameters: q, ship, view
// (grid | list), page.

const PAGE_SIZE = 36

// The address keeps the old values (grid, list); the control names them.
const VIEWS = [
  { value: 'grid', label: 'Tiles' },
  { value: 'list', label: 'Rows' },
]

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

function shipOptions(paints) {
  const ships = new Map()
  for (const p of paints) for (const v of p.vehicles) if (!ships.has(v.slug)) ships.set(v.slug, v.name)
  return [...ships.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label }))
}

function matches(paint, ship, q) {
  if (ship !== 'all' && !paint.vehicles.some((v) => v.slug === ship)) return false
  if (!q) return true
  const needle = q.toLowerCase()
  return paint.name.toLowerCase().includes(needle) || paint.vehicles.some((v) => v.name.toLowerCase().includes(needle))
}

// What a tile says under the name: the one ship it fits, or how many.
function fits(paint) {
  if (paint.vehicles.length === 0) return null
  return paint.vehicles.length === 1 ? paint.vehicles[0].name : plural(paint.vehicles.length, 'ship')
}

export default function PaintBrowser() {
  const { data: paints, loading, error, refetch } = usePaints()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || ''
  const ship = params.get('ship') || 'all'
  const view = params.get('view') === 'list' ? 'list' : 'grid'
  const page = Math.max(1, parseInt(params.get('page') || '1', 10) || 1)
  const [viewing, setViewing] = useState(null)

  // Each filter or view change is its own history entry; typing replaces it.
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

  const ships = useMemo(() => shipOptions(paints ?? []), [paints])
  const filtered = useMemo(() => (paints ?? []).filter((p) => matches(p, ship, q)), [paints, ship, q])
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, pageCount)
  const shown = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)

  // Back to the top after a page change, not on first load.
  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return }
    window.scrollTo(0, 0)
  }, [page])

  if (loading) return <LoadingState shape="grid" label="Loading paints" />
  if (error || !paints) {
    return <ErrorState title="The paint list didn't load" description="Check your connection, then try again." onRetry={refetch} />
  }

  const filters = (
    <Select
      label="Ship"
      value={ship}
      onChange={(v) => update({ ship: v })}
      options={[{ value: 'all', label: 'All ships' }, ...ships]}
      className="w-full md:w-72"
    />
  )
  const Item = view === 'list' ? ListRow : Tile

  return (
    <div className="space-y-8">
      <PageHeader title="Paints" description={`${plural(paints.length, 'paint')} for ${plural(ships.length, 'ship')}.`} />

      <div className="space-y-4">
        <SearchField label="Search paints" placeholder="Search paints or ships" value={q} onChange={(v) => update({ q: v }, { replace: true })} className="max-w-md" />
        <FilterBar filters={filters} activeCount={ship === 'all' ? 0 : 1} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-muted">{plural(filtered.length, 'paint')}</p>
          <Segmented label="View" options={VIEWS} value={view} onChange={(v) => update({ view: v === 'grid' ? null : v }, { keepPage: true })} />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No paints match"
          description="Try a different search, or clear the filters to see every paint."
          action={<Button variant="secondary" onClick={() => update({ q: null, ship: null })}>Clear filters</Button>}
        />
      ) : (
        <ul
          aria-label="Paints"
          data-view={view === 'list' ? 'rows' : 'tiles'}
          className={view === 'list' ? 'space-y-3' : 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'}
        >
          {shown.map((paint) => {
            const canView = Boolean(paint.render && paint.render_item_key)
            return (
              <li key={paint.id} className="relative">
                <Item
                  to={`/paints/${encodeURIComponent(paint.slug)}`}
                  src={paintPicture(paint)}
                  name={paint.name}
                  maker={fits(paint)}
                  className={view === 'list' ? (canView ? 'pr-16' : '') : 'h-full'}
                />
                {/* A sibling of the link, not inside it: a button cannot sit in a link. */}
                {canView && (
                  <IconButton
                    label={`Open large view of ${paint.name}`}
                    icon={Maximize2}
                    onClick={() => setViewing(paint)}
                    className={`absolute border border-line bg-surface-card ${view === 'list' ? 'right-3 top-1/2 -translate-y-1/2' : 'right-5 top-5'}`}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}

      <Pagination page={current} pageCount={pageCount} onChange={(p) => update({ page: p === 1 ? null : String(p) }, { keepPage: true })} />

      {viewing && (
        <RenderViewer
          kind="vehicle"
          itemKey={viewing.render_item_key}
          initialVariant={viewing.class_name?.toLowerCase() ?? ''}
          title={viewing.name}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  )
}
