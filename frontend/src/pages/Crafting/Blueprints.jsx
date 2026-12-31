import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  useCrafting, useUserBlueprints, setBlueprintState, updateBlueprintBuild, deleteBlueprintBuild,
} from '../../hooks/useAPI'
import { useSession } from '../../lib/auth-client'
import Button from '../../ui/Button'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import FilterBar from '../../ui/FilterBar'
import LoadingState from '../../ui/LoadingState'
import Pagination from '../../ui/Pagination'
import Pill from '../../ui/Pill'
import SearchField from '../../ui/SearchField'
import Segmented from '../../ui/Segmented'
import Select from '../../ui/Select'
import CraftingTabs from './CraftingTabs'
import BlueprintEntry from './BlueprintEntry'
import BlueprintCompare from './BlueprintCompare'
import { SUB_FILTERS } from './v2/blueprintCategory'
import {
  CATEGORIES, blueprintNumbers, categoryLabel, categoryOf, matchBlueprints, readCategory, readListFilters,
  savedBuildEntries, subFilterOptions,
} from './blueprintFacts'
import { lineUpNumbers } from '../../ui/showroomNumbers'

// Blueprints of one category line their numbers up (a list can mix kinds).
const BLUEPRINT_SLOTS = { groupOf: ({ bp }) => categoryOf(bp), where: 'Blueprints' }

// Crafting's blueprint list (UX overhaul plan 24): the five categories as a
// strip, one FilterBar, tiles or rows, compare, and for a signed-in player
// owned, wishlist and saved builds.

const VIEW_KEY = 'blueprintView'
const TYPE_KEY = 'blueprintType'
const MAX_COMPARE = 3
const PAGE_SIZE = { tiles: 60, rows: 100 }
const VIEWS = [{ value: 'tiles', label: 'Tiles' }, { value: 'rows', label: 'Rows' }]
const SHOW_OPTIONS = [
  { value: 'all', label: 'All blueprints' },
  { value: 'owned', label: 'Owned' },
  { value: 'wishlist', label: 'Wishlist' },
  { value: 'sim', label: 'Saved builds' },
]

const stored = (key) => (typeof localStorage === 'undefined' ? null : localStorage.getItem(key))

export default function Blueprints() {
  const { data: session } = useSession()
  const signedIn = !!session?.user
  const crafting = useCrafting()
  const userBp = useUserBlueprints(signedIn)
  const [params, setParams] = useSearchParams()
  const [view, setView] = useState(() => (stored(VIEW_KEY) === 'list' ? 'rows' : 'tiles'))
  const [compare, setCompare] = useState([])
  const [pending, setPending] = useState({})
  const [actionError, setActionError] = useState(null)

  const category = readCategory(params.get('type'), stored(TYPE_KEY))
  const f = readListFilters(params)
  const axes = SUB_FILTERS[category] ?? []
  const page = Math.max(1, Number.parseInt(params.get('page'), 10) || 1)

  useEffect(() => { localStorage.setItem(TYPE_KEY, category) }, [category])

  // Each change is its own history entry; typing replaces it. Any change
  // but the page itself goes back to page one.
  function update(changes, { replace = false } = {}) {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(changes)) {
        if (v === null || v === '') next.delete(k)
        else next.set(k, v)
      }
      if (!('page' in changes)) next.delete('page')
      return next
    }, { replace })
  }

  function filterKeys() {
    return Object.fromEntries([...params.keys()].filter((k) => k.startsWith('f_')).map((k) => [k, null]))
  }

  function setCategory(id) {
    setCompare([])
    update({ type: id, ...filterKeys() })
  }

  function clearFilters() {
    update({ q: null, state: null, ...filterKeys() })
  }

  function changeView(v) {
    setView(v)
    localStorage.setItem(VIEW_KEY, v === 'rows' ? 'list' : 'grid')
  }

  const all = crafting.data?.blueprints
  const items = userBp.data?.items
  const marks = useMemo(() => {
    const owned = new Set()
    const wishlist = new Set()
    const sim = new Set()
    for (const item of items || []) {
      if (!item.blueprint_uuid) continue
      if (item.is_owned) owned.add(item.blueprint_uuid)
      if (item.is_wishlist) wishlist.add(item.blueprint_uuid)
      if (item.has_quality_config || item.builds?.length) sim.add(item.blueprint_uuid)
    }
    // A change on its way to the server shows at once.
    for (const [key, on] of Object.entries(pending)) {
      const [field, uuid] = key.split(':')
      const set = field === 'owned' ? owned : wishlist
      if (on) set.add(uuid)
      else set.delete(uuid)
    }
    return { owned, wishlist, sim }
  }, [items, pending])

  async function act(run, message, done) {
    setActionError(null)
    try {
      await run()
    } catch {
      setActionError(message)
    }
    await userBp.refetch?.()
    done?.()
  }

  function mark(bp, field, on) {
    const key = `${field}:${bp.uuid}`
    setPending((p) => ({ ...p, [key]: on }))
    act(
      () => setBlueprintState({ blueprintUuid: bp.uuid, [field]: on }),
      "Your blueprints didn't update. Try again.",
      () => setPending((p) => { const n = { ...p }; delete n[key]; return n }),
    )
  }
  const onSetMade = (build, qty) => act(() => updateBlueprintBuild(build.id, { craftedQuantity: Math.max(0, qty) }), "Your build count didn't update. Try again.")
  const onDeleteBuild = (build) => act(() => deleteBlueprintBuild(build.id), "The build wasn't deleted. Try again.")

  if (crafting.loading) return <CraftingTabs current="blueprints"><LoadingState shape="grid" label="Loading blueprints" /></CraftingTabs>
  if (crafting.error || !all) {
    return (
      <CraftingTabs current="blueprints">
        <ErrorState title="The blueprint list didn't load" description="Check your connection, then try again." onRetry={crafting.refetch} />
      </CraftingTabs>
    )
  }

  const byUuid = new Map(all.filter((bp) => bp.uuid).map((bp) => [bp.uuid, bp]))
  const inCategory = all.filter((bp) => categoryOf(bp) === category)
  const showSaved = signedIn && f.show === 'sim'
  const entries = showSaved
    ? savedBuildEntries(items, byUuid, category, f, axes).map((e) => ({ key: e.key, bp: e.bp, saved: e }))
    : matchBlueprints(all, category, signedIn ? f : { ...f, show: 'all' }, axes, marks).map((bp) => ({ key: String(bp.id), bp }))
  const pageSize = PAGE_SIZE[view]
  const pageCount = Math.max(1, Math.ceil(entries.length / pageSize))
  const onPage = entries.slice((Math.min(page, pageCount) - 1) * pageSize, Math.min(page, pageCount) * pageSize)
  const activeCount = Object.keys(f.sub).length + (signedIn && f.show !== 'all' ? 1 : 0)
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c.id, 0]))
  for (const bp of all) {
    const c = categoryOf(bp)
    if (c in counts) counts[c] += 1
  }

  const compareIds = new Set(compare.map((bp) => bp.id))
  const toggleCompare = (bp) => setCompare((list) => (compareIds.has(bp.id) ? list.filter((x) => x.id !== bp.id) : [...list, bp].slice(0, MAX_COMPARE)))

  const filters = (
    <>
      {axes.map((axis) => {
        const options = subFilterOptions(inCategory, axis)
        if (options.length === 0) return null
        return (
          <Select
            key={axis.key}
            label={axis.label}
            value={f.sub[axis.key] ?? ''}
            onChange={(v) => update({ [`f_${axis.key}`]: v })}
            options={[
              { value: '', label: `Any ${axis.label.toLowerCase()}` },
              ...options.map((o) => ({ value: o.value, label: `${o.label} (${o.count.toLocaleString('en-US')})` })),
            ]}
            className="w-full md:w-48"
          />
        )
      })}
      {signedIn && (
        <Select label="Show" value={f.show} onChange={(v) => update({ state: v === 'all' ? null : v })} options={SHOW_OPTIONS} className="w-full md:w-48" />
      )}
    </>
  )

  return (
    <CraftingTabs current="blueprints">
      <div className={`space-y-8 ${compare.length ? 'pb-32' : ''}`}>
        {actionError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-card p-4">
            <p className="text-base text-ink">{actionError}</p>
            <Button variant="quiet" onClick={() => setActionError(null)}>Dismiss</Button>
          </div>
        )}

        <div className="space-y-4">
          <div role="group" aria-label="Category" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
            {CATEGORIES.map((c) => (
              <Pill key={c.id} selected={category === c.id} onClick={() => setCategory(c.id)} className="shrink-0">
                {c.label}
                <span className="tabular-nums">{counts[c.id].toLocaleString('en-US')}</span>
              </Pill>
            ))}
          </div>
          <SearchField
            label="Search blueprints"
            placeholder="Search by name"
            value={f.q}
            onChange={(v) => update({ q: v }, { replace: true })}
            className="max-w-md"
          />
          <FilterBar filters={filters} activeCount={activeCount} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-muted">
              {entries.length === 1 ? '1 ' : `${entries.length.toLocaleString('en-US')} `}
              {showSaved ? (entries.length === 1 ? 'saved build' : 'saved builds') : (entries.length === 1 ? 'blueprint' : 'blueprints')}
              {'. A range runs from the base item to the best quality you can craft.'}
            </p>
            <Segmented label="View" options={VIEWS} value={view} onChange={changeView} />
          </div>
        </div>

        {entries.length === 0 ? (
          <EmptyState
            title={showSaved ? 'No saved builds here' : 'No blueprints match'}
            description={showSaved
              ? 'Save a build from a blueprint\'s quality sim and it shows here.'
              : 'Try a different search, or clear the filters to see every blueprint in this category.'}
            action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
          />
        ) : (
          <ul
            aria-label="Blueprints"
            data-view={view}
            className={view === 'tiles' ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' : 'space-y-3'}
          >
            {lineUpNumbers(onPage.map((e) => ({ ...e, numbers: blueprintNumbers(e.bp, e.saved?.statsOverride ?? null) })), BLUEPRINT_SLOTS).map(({ key, bp, saved, numbers }) => (
              <BlueprintEntry
                key={key}
                bp={bp}
                numbers={numbers}
                view={view}
                signedIn={signedIn}
                saved={saved}
                compare={{ checked: compareIds.has(bp.id), disabled: !compareIds.has(bp.id) && compare.length >= MAX_COMPARE }}
                onToggleCompare={toggleCompare}
                owned={!!bp.uuid && marks.owned.has(bp.uuid)}
                onToggleOwned={(b, on) => mark(b, 'owned', on)}
                wishlisted={!!bp.uuid && marks.wishlist.has(bp.uuid)}
                onToggleWishlist={(b, on) => mark(b, 'wishlist', on)}
                onSetMade={onSetMade}
                onDeleteBuild={onDeleteBuild}
              />
            ))}
          </ul>
        )}

        <Pagination page={Math.min(page, pageCount)} pageCount={pageCount} onChange={(p) => update({ page: p === 1 ? null : String(p) }, { replace: true })} />

        <BlueprintCompare
          items={compare}
          max={MAX_COMPARE}
          category={categoryLabel(categoryOf(compare[0] ?? {})) ?? categoryLabel(category)}
          onRemove={(bp) => setCompare((list) => list.filter((x) => x.id !== bp.id))}
          onClear={() => setCompare([])}
        />
      </div>
    </CraftingTabs>
  )
}
