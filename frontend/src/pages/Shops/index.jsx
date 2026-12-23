// /shops on the Showroom kit (UX overhaul plan 33): find a shop and where it
// is. Each shop leads to its page (/poi/shop/:slug, plan 30) and its place to
// the place's page. Looking for an item goes to the Item Finder, whose item
// pages list the shops that sell it. Search ?q, type ?type, system ?system,
// place ?loc ("unlocated" for none) and ?page are kept in the address; the
// old page's ?type, ?loc and ?q links keep working.
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAPI } from '../../hooks/useAPI'
import useAddressFilters from '../../hooks/useAddressFilters'
import PageHeader from '../../ui/PageHeader'
import SearchField from '../../ui/SearchField'
import FilterBar from '../../ui/FilterBar'
import Select from '../../ui/Select'
import Button from '../../ui/Button'
import LinkList from '../../ui/LinkList'
import Pagination from '../../ui/Pagination'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import { SYSTEMS, plural } from '../POI/locationsList'
import {
  DEFAULTS, PAGE_SIZE, shopList, filterShopList, shopFilterOptions, chosenType, shopListItem, itemSearchLink,
} from './shopsList'

const SYSTEM_OPTIONS = [{ value: 'all', label: 'Any system' }, ...SYSTEMS]

function ItemSearch() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  return (
    <form
      role="search"
      aria-label="Find an item"
      className="flex flex-col gap-3 rounded-xl border border-line bg-surface-card p-4 sm:flex-row sm:items-center"
      onSubmit={(e) => {
        e.preventDefault()
        navigate(itemSearchLink(q))
      }}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-base font-semibold text-ink">Looking for an item?</p>
        <p className="text-sm text-ink-muted">Search for it in the Item Finder. Each item's page lists the shops that sell it.</p>
      </div>
      <SearchField label="Find an item" placeholder="Find an item" value={q} onChange={setQ} className="w-full sm:max-w-xs" />
      <Button type="submit">Find where to buy it</Button>
    </form>
  )
}

// Back to the top after a page change, not on first load.
function useTopOnPage(page) {
  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return }
    window.scrollTo?.(0, 0)
  }, [page])
}

export default function Shops() {
  const { data, loading, error, refetch } = useAPI('/gamedata/shops')
  const { values: f, set } = useAddressFilters(DEFAULTS)
  useTopOnPage(f.page)

  let body
  if (error && !data) {
    console.error('[shops] list failed to load', error)
    body = <ErrorState title="The shop list didn't load" description="Check your connection, then try again." onRetry={refetch} />
  } else if (loading || !data) {
    body = <LoadingState label="Loading shops" />
  } else {
    const rows = shopList(data)
    const list = filterShopList(rows, f)
    const { types, places } = shopFilterOptions(rows)
    const pageCount = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
    const page = Math.min(Math.max(1, parseInt(f.page, 10) || 1), pageCount)
    const shown = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
    const type = chosenType(f.type, rows)
    const place = places.some((p) => p.value === f.loc) ? f.loc : 'all'
    const activeCount = [type, f.system, place].filter((v) => v !== 'all').length
    const choose = (changes) => set({ ...changes, page: '' })
    const clear = () => choose({ q: '', type: '', system: '', loc: '' })

    const filters = (
      <>
        <Select label="Shop type" value={type} onChange={(v) => choose({ type: v })} options={types} />
        <Select label="System" value={f.system} onChange={(v) => choose({ system: v })} options={SYSTEM_OPTIONS} />
        <Select label="Place" value={place} onChange={(v) => choose({ loc: v })} options={places} />
      </>
    )
    body = (
      <div className="space-y-5">
        <div className="space-y-4">
          <SearchField
            label="Search shops"
            placeholder="Search shops or places"
            value={f.q}
            onChange={(v) => set({ q: v, page: '' }, { replace: true })}
            className="w-full sm:max-w-sm"
          />
          <FilterBar filters={filters} activeCount={activeCount} />
        </div>
        <p className="text-sm text-ink-muted" aria-live="polite">
          {list.length === rows.length ? plural(rows.length, 'shop') : `${list.length.toLocaleString()} of ${plural(rows.length, 'shop')}`}
        </p>
        {list.length === 0 ? (
          <EmptyState
            title="No shop matches"
            description="Try a different search, or clear the filters to see every shop."
            action={<Button variant="secondary" onClick={clear}>Clear filters</Button>}
          />
        ) : (
          <>
            <LinkList label="Shops" items={shown.map(shopListItem)} />
            <Pagination label="Pages of shops" page={page} pageCount={pageCount} onChange={(n) => set({ page: n > 1 ? String(n) : '' })} />
          </>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <PageHeader title="Shops" description="Every shop that stocks something, and where it is. Open a shop to see what it sells and for how much." />
      <ItemSearch />
      {body}
    </div>
  )
}
