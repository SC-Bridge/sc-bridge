import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  useLoot, useLootCollection, toggleLootWishlist, useLootWishlist, useLootCrafted, useLootSavedBuilds,
  setLootCollectionQuantity, updateBlueprintBuild,
} from '../../hooks/useAPI'
import { useSession } from '../../lib/auth-client'
import { effectiveCategory } from '../../lib/lootDisplay'
import PageHeader from '../../ui/PageHeader'
import SearchField from '../../ui/SearchField'
import FilterBar from '../../ui/FilterBar'
import Select from '../../ui/Select'
import Segmented from '../../ui/Segmented'
import Button from '../../ui/Button'
import Pagination from '../../ui/Pagination'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { PAGE_SIZE_GRID, PAGE_SIZE_LIST, buildShoppingList, buildSyntheticItem } from './lootHelpers'
import {
  CATEGORY_NAMES, MAX_COMPARE, SHOW_OPTIONS, SOURCE_OPTIONS, activeFilterCount, categoryCounts,
  dimensionLabel, dimensionOptions, dimensionsFor, featuredItem, filterBuilds, filterItems, hasAnyFilter,
  makerOptions, rarityOptions, readFilters, setOptions, sortItems, sortOptions,
} from './itemFinder'
import CategoryStrip from './CategoryStrip'
import ItemEntry from './ItemEntry'
import FeaturedItem from './FeaturedItem'
import YourCollection from './YourCollection'
import CompareBar from './CompareBar'
import DetailPanel from './DetailPanel'

const VIEWS = [
  { value: 'tiles', label: 'Tiles' },
  { value: 'rows', label: 'Rows' },
]

// Address keys that hold a filter; the category strip clears the ones that
// belong to a category, Clear filters clears them all.
const FILTER_PARAMS = ['q', 'cat', 'category', 'brand', 'set', 'rarities', 'sources', 'show', 'sub']
const isDimParam = (key) => key.startsWith('f_') || key.startsWith('fx_')

const SEVERAL = '__several'

// A filter as one Select. An older link may hold several values (or, for a
// sub-type, values left out); that shows as one extra choice so the control
// still says what is set.
function ChoiceSelect({ label, values = [], excluded = [], options, all, onChange, describe = (v) => v }) {
  if (options.length < 2 && values.length === 0 && excluded.length === 0) return null
  let value = ''
  let extra = []
  if (values.length === 1 && excluded.length === 0 && options.some((o) => o.value === values[0])) {
    value = values[0]
  } else if (values.length > 0 || excluded.length > 0) {
    value = SEVERAL
    const text = values.length > 1 ? `${values.length} chosen` : values.length === 1 ? describe(values[0]) : `Not ${excluded.map(describe).join(', ')}`
    extra = [{ value: SEVERAL, label: text }]
  }
  return (
    <Select
      label={label}
      value={value}
      onChange={(v) => { if (v !== SEVERAL) onChange(v || null) }}
      options={[{ value: '', label: all }, ...extra, ...options]}
      className="w-full md:w-48"
    />
  )
}

export default function LootDB() {
  const { uuid: routeUuid } = useParams()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [params, setParams] = useSearchParams()
  const { data: session } = useSession()
  const signedIn = !!session?.user

  const loot = useLoot()
  const collection = useLootCollection(signedIn)
  const wishlist = useLootWishlist(signedIn)
  const crafted = useLootCrafted(signedIn)
  const savedBuilds = useLootSavedBuilds(signedIn)

  const [actionError, setActionError] = useState(null)
  const f = readFilters(params)
  const all = loot.data
  const craftedMap = crafted.data
  const buildsByUuid = savedBuilds.data

  // Each filter, sort or view change is its own history entry, so a back
  // step undoes it. Typing, compare and paging replace the entry instead.
  const update = useCallback((changes, { replace = false, keepPage = false } = {}) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(changes)) {
        if (v === null || v === '' || v === 'all') next.delete(k)
        else next.set(k, v)
      }
      if (!keepPage) next.delete('page')
      return next
    }, { replace })
  }, [setParams])

  const clearing = (keys) => {
    const changes = Object.fromEntries(keys.map((k) => [k, null]))
    for (const k of params.keys()) if (isDimParam(k)) changes[k] = null
    return changes
  }
  const clearFilters = () => update(clearing(FILTER_PARAMS))
  const setCategory = (id) => update({ ...clearing(['cat', 'brand', 'set', 'sub']), category: id })

  const collected = useMemo(() => new Map((collection.data || []).map((e) => [e.loot_uuid, e.quantity])), [collection.data])
  const wishlistIds = useMemo(() => new Set((wishlist.data || []).map((i) => i.uuid)), [wishlist.data])
  const shoppingList = useMemo(() => buildShoppingList(wishlist.data), [wishlist.data])

  // A player's saved builds, each as the base item with the build's tuned
  // stats and name, so search and the Your builds filter find them.
  const buildItems = useMemo(() => {
    if (!buildsByUuid || !all) return []
    const byUuid = new Map(all.map((i) => [i.uuid, i]))
    return Object.entries(buildsByUuid).flatMap(([uuid, builds]) => builds.map((b) => buildSyntheticItem(byUuid.get(uuid), b)).filter(Boolean))
  }, [buildsByUuid, all])

  const buildNames = useMemo(() => Object.fromEntries(
    Object.entries(buildsByUuid || {}).map(([uuid, builds]) => [uuid, builds.map((b) => b.name).join(' ')]),
  ), [buildsByUuid])

  // A few thousand items: filter when the address or the player's data
  // changes, not on every render.
  const query = params.toString()
  const shown = useMemo(() => {
    if (!all) return []
    const q = readFilters(new URLSearchParams(query))
    const base = q.show === 'builds' ? [] : filterItems(all, q, signedIn ? { collected, wishlistIds, craftedMap, buildNames } : {})
    const builds = signedIn && (q.show === 'all' || q.show === 'builds') ? filterBuilds(buildItems, q) : []
    return sortItems(base.concat(builds), q.sort)
  }, [all, query, signedIn, collected, wishlistIds, craftedMap, buildNames, buildItems])

  const categories = useMemo(() => categoryCounts(all), [all])
  const featured = useMemo(() => featuredItem(all), [all])

  const pageSize = f.view === 'tiles' ? PAGE_SIZE_GRID : PAGE_SIZE_LIST
  const pageCount = Math.max(1, Math.ceil(shown.length / pageSize))
  const page = Math.min(f.page, pageCount)
  const onPage = shown.slice((page - 1) * pageSize, page * pageSize)

  // Back to the top after a page change, not on first load.
  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return }
    window.scrollTo(0, 0)
  }, [page])

  // Compare: up to three items from one category, kept in the address.
  const compareIds = (params.get('cmp') || '').split(',').filter(Boolean)
  const compareItems = compareIds.map((id) => all?.find((i) => i.uuid === id)).filter(Boolean)
  const compareCategory = compareItems[0] ? effectiveCategory(compareItems[0]) : null
  const setCompare = (ids) => update({ cmp: ids.join(',') || null }, { replace: true, keepPage: true })
  const toggleCompare = (id) => setCompare(compareIds.includes(id) ? compareIds.filter((c) => c !== id) : [...compareIds, id])
  const compareState = (item) => {
    const checked = compareIds.includes(item.uuid)
    const full = compareIds.length >= MAX_COMPARE
    const otherCategory = compareCategory !== null && effectiveCategory(item) !== compareCategory
    return { checked, disabled: !checked && (full || otherCategory) }
  }

  // The build panel opens from ?build=, and /loot/:uuid still opens the item
  // panel until the detail page replaces it (plan 22).
  const buildParam = params.get('build')
  const openBuild = buildParam ? buildItems.find((b) => String(b._build.id) === buildParam) : null
  const panel = openBuild ? { uuid: openBuild.uuid, build: openBuild._build } : routeUuid ? { uuid: routeUuid, build: null } : null
  const buildHref = (id) => {
    const next = new URLSearchParams(params)
    next.set('build', id)
    return `${pathname}?${next}`
  }
  const closePanel = () => {
    if (openBuild) update({ build: null }, { keepPage: true })
    else navigate('/loot', { replace: true })
  }

  async function act(run, refetch, message) {
    setActionError(null)
    try {
      await run()
      refetch()
    } catch {
      setActionError(message)
    }
  }
  const onToggleWishlist = (uuid, on) => act(() => toggleLootWishlist(uuid, on), wishlist.refetch, "Your wishlist didn't update. Try again.")
  const onSetCollected = (uuid, qty) => act(() => setLootCollectionQuantity(uuid, Math.max(0, qty)), collection.refetch, "Your collection didn't update. Try again.")
  const onSetMade = (id, qty) => act(() => updateBlueprintBuild(id, { craftedQuantity: Math.max(0, qty) }), savedBuilds.refetch, "Your build count didn't update. Try again.")

  if (loot.loading) return <LoadingState shape="grid" label="Loading items" />
  if (loot.error) {
    return <ErrorState title="The item list didn't load" description="Check your connection, then try again." onRetry={loot.refetch} />
  }

  const total = all?.length ?? 0
  const sorts = sortOptions(f.category)
  const sortValue = sorts.some((s) => s.value === f.sort) ? f.sort : 'name'
  const showFeatured = featured && page === 1 && !hasAnyFilter(f)
  const sets = setOptions(all, f.category, f.brand)

  const filters = (
    <>
      <ChoiceSelect label="Maker" all="All makers" values={f.brand ? [f.brand] : []} options={makerOptions(all, f.category)} onChange={(v) => update({ brand: v, set: null })} />
      {(sets.length > 1 || f.set) && (
        <ChoiceSelect label="Set" all="All sets" values={f.set ? [f.set] : []} options={sets} onChange={(v) => update({ set: v })} />
      )}
      {dimensionsFor(f.category).map((dim) => (
        <ChoiceSelect
          key={dim.key}
          label={dim.label}
          all={`Any ${dim.label.toLowerCase()}`}
          values={f.dims[dim.key].inc}
          excluded={f.dims[dim.key].exc}
          options={dimensionOptions(all, dim, f.category)}
          describe={(v) => dimensionLabel(dim, v)}
          onChange={(v) => update({ [`f_${dim.key}`]: v, [`fx_${dim.key}`]: null })}
        />
      ))}
      <ChoiceSelect label="Rarity" all="Any rarity" values={f.rarities} options={rarityOptions(all)} onChange={(v) => update({ rarities: v })} />
      <ChoiceSelect
        label="Found in"
        all="Anywhere"
        values={f.sources}
        options={SOURCE_OPTIONS}
        describe={(v) => SOURCE_OPTIONS.find((o) => o.value === v)?.label || v}
        onChange={(v) => update({ sources: v })}
      />
      {signedIn && (
        <Select label="Show" value={f.show} onChange={(v) => update({ show: v })} options={SHOW_OPTIONS} className="w-full md:w-48" />
      )}
    </>
  )
  const sort = (
    <Select label="Sort by" value={sortValue} onChange={(v) => update({ sort: v === 'name' ? null : v })} options={sorts} className="w-full md:w-44" />
  )

  return (
    <div className={`space-y-8 ${compareItems.length ? 'pb-32' : ''}`}>
      <PageHeader
        title="Item Finder"
        description={`${total.toLocaleString('en-US')} weapons, armour, clothing and ship parts, with where each one is found.`}
      />

      {signedIn && (
        <YourCollection collected={collected.size} total={total} wishlisted={wishlistIds.size} shoppingList={shoppingList} />
      )}

      {actionError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-card p-4">
          <p className="text-base text-ink">{actionError}</p>
          <Button variant="quiet" onClick={() => setActionError(null)}>Dismiss</Button>
        </div>
      )}

      {showFeatured && <FeaturedItem item={featured} />}

      <div className="space-y-4">
        <CategoryStrip categories={categories} total={total} active={f.category} onSelect={setCategory} />
        <SearchField
          label="Search items"
          placeholder="Search by name, maker or build"
          value={f.q}
          onChange={(v) => update({ q: v }, { replace: true })}
          className="max-w-md"
        />
        <FilterBar filters={filters} sort={sort} activeCount={activeFilterCount(f)} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-muted">{shown.length === 1 ? '1 item' : `${shown.length.toLocaleString('en-US')} items`}</p>
          <Segmented
            label="View"
            options={VIEWS}
            value={f.view}
            onChange={(v) => update({ view: v === 'rows' ? 'list' : null })}
          />
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          title="No items match"
          description="Try a different search, or clear the filters to see every item."
          action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
        />
      ) : (
        <ul
          aria-label="Items"
          data-view={f.view}
          className={f.view === 'tiles' ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' : 'space-y-3'}
        >
          {onPage.map((item) => (
            <ItemEntry
              key={item._build ? `build-${item._build.id}` : item.uuid}
              item={item}
              view={f.view}
              to={item._build ? buildHref(item._build.id) : `/loot/${item.uuid}/detail`}
              withCategory={f.category === 'all'}
              crafted={signedIn ? craftedMap?.[item.uuid] ?? 0 : 0}
              signedIn={signedIn}
              compare={compareState(item)}
              onToggleCompare={toggleCompare}
              wishlisted={wishlistIds.has(item.uuid)}
              onToggleWishlist={onToggleWishlist}
              collected={collected.get(item.uuid) ?? 0}
              onSetCollected={onSetCollected}
              onSetMade={onSetMade}
            />
          ))}
        </ul>
      )}

      <Pagination page={page} pageCount={pageCount} onChange={(p) => update({ page: p === 1 ? null : String(p) }, { replace: true, keepPage: true })} />

      <CompareBar
        items={compareItems}
        max={MAX_COMPARE}
        category={compareCategory}
        onRemove={(id) => setCompare(compareIds.filter((c) => c !== id))}
        onClear={() => setCompare([])}
      />

      {panel && (
        <DetailPanel
          uuid={panel.uuid}
          build={panel.build}
          manufacturerName={all?.find((i) => i.uuid === panel.uuid)?.manufacturer_name ?? null}
          collectionQty={collected.get(panel.uuid) ?? 0}
          craftedQty={craftedMap?.[panel.uuid] ?? 0}
          onSetCollectionQty={onSetCollected}
          onSetBuildQty={onSetMade}
          wishlisted={wishlistIds.has(panel.uuid)}
          onToggleWishlist={onToggleWishlist}
          isAuthed={signedIn}
          onClose={closePanel}
        />
      )}
    </div>
  )
}
