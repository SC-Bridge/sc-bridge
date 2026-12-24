import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useHangar, useStatus, useRsiAccounts } from '../../hooks/useAPI'
import AccountFilter from '../../components/AccountFilter'
import PrivacyMask from '../../components/PrivacyMask'
import SyncStalenessBanner from '../../components/SyncStalenessBanner'
import useAccountFilter from '../../hooks/useAccountFilter'
import useValueMode from '../../hooks/useValueMode'
import { meltStatesFor, hangarMeltSummary } from '../../lib/hangarMelt'
import Button from '../../ui/Button'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import FilterBar from '../../ui/FilterBar'
import KeyNumbers from '../../ui/KeyNumbers'
import LinkButton from '../../ui/LinkButton'
import LoadingState from '../../ui/LoadingState'
import PageHeader from '../../ui/PageHeader'
import Pill from '../../ui/Pill'
import SearchField from '../../ui/SearchField'
import Segmented from '../../ui/Segmented'
import Select from '../../ui/Select'
import { buildItemFilter, countKinds, kindLabel, orderedKinds } from './Hangar.helpers'
import { ItemTile } from './HangarItem'
import PledgeRow from './PledgeRow'
import {
  PAGE_SIZE, SORT_CHOICES, groupPledges, itemCount, itemValueText, pledgeCount, pledgeMatches, readView,
  sortItems, sortPledges,
} from './hangarList'

const VIEWS = [{ value: 'pledges', label: 'Pledges' }, { value: 'items', label: 'Items' }]
const VALUE_MODES = [{ value: 'pledge', label: 'Pledge' }, { value: 'melt', label: 'Melt' }]
const dollars = (cents) => `$${Math.round(cents / 100).toLocaleString('en-US')}`

/**
 * /hangar (UX overhaul plan 42): everything in the player's RSI hangar. Opens
 * on the pledges, each opening to show what is in it; the item view lists
 * every item, 60 at a time. View, search, kind, maker and sort live in the
 * address (?view, ?q, ?kind, ?mfr, ?sort); the old ?view=grid and ?view=list
 * links open the item view. The account filter (?accts) narrows everything.
 */
export default function Hangar() {
  const { data, loading, error, refetch } = useHangar()
  const { data: appStatus } = useStatus()
  const { data: rsiAccountsData } = useRsiAccounts({ skip: !appStatus?.features?.multiAccount })
  const rsiAccounts = rsiAccountsData?.accounts
  const [searchParams, setSearchParams] = useSearchParams()
  const { isMelt, valueMode, setValueMode } = useValueMode()

  const view = readView(searchParams)
  const search = searchParams.get('q') ?? ''
  const kindFilter = searchParams.get('kind') ?? 'all'
  const mfrFilter = searchParams.get('mfr') ?? 'all'
  const sort = searchParams.get('sort') ?? 'newest'

  function set(patch) {
    setSearchParams((prev) => {
      for (const [k, v] of Object.entries(patch)) {
        if (!v || v === 'all') prev.delete(k)
        else prev.set(k, v)
      }
      return prev
    }, { replace: true })
  }

  const accountFilter = useAccountFilter(rsiAccounts)
  const allItems = data?.items
  // The account filter narrows everything below: counts, melt totals, search.
  const items = useMemo(
    () => (allItems ?? []).filter((i) => accountFilter.matches(i.rsi_account_id)),
    [allItems, accountFilter.matches],
  )
  const pledges = useMemo(() => groupPledges(items), [items])
  const pledgeById = useMemo(() => new Map(pledges.map((p) => [p.id, p])), [pledges])
  const counts = useMemo(() => countKinds(items), [items])
  const kinds = useMemo(() => orderedKinds(counts), [counts])

  // Melt facts cover the whole hangar for the chosen accounts, never the
  // search: "what can I raise?" must not change because someone typed.
  const meltSummary = useMemo(() => hangarMeltSummary(items), [items])
  const meltStates = useMemo(() => meltStatesFor(items), [items])
  const meltKnown = items.some((i) => i?.pledge_is_reclaimable != null)
  const melt = isMelt && meltKnown

  const makers = useMemo(() => {
    const map = new Map()
    for (const item of items) {
      const code = item.manufacturer_code
      if (!code) continue
      const prev = map.get(code)
      if (prev) prev.count += 1
      else map.set(code, { code, name: item.manufacturer_name || code, count: 1 })
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name))
  }, [items])

  const filters = { search, kindFilter, mfrFilter }
  const shownPledges = view === 'pledges' ? sortPledges(pledges.filter((p) => pledgeMatches(p, filters)), sort) : []
  const shownItems = view === 'items' ? sortItems(items.filter(buildItemFilter(filters)), sort) : []

  // "Show more" counts from PAGE_SIZE again whenever what is listed changes.
  const listKey = [view, search, kindFilter, mfrFilter, sort, searchParams.get('accts') ?? ''].join('|')
  const [more, setMore] = useState({ key: '', count: PAGE_SIZE })
  const limit = more.key === listKey ? more.count : PAGE_SIZE

  useEffect(() => { if (error) console.error('[hangar] the hangar did not load', error) }, [error])

  if (loading) return <LoadingState label="Loading your hangar" />
  if (error) {
    return <ErrorState title="Your hangar didn't load" description="Check your connection and try again." onRetry={refetch} />
  }

  const empty = items.length === 0
  const clearFilters = () => set({ q: '', kind: '', mfr: '' })
  const filterControls = makers.length > 1 && (
    <Select
      label="Maker"
      value={mfrFilter}
      onChange={(v) => set({ mfr: v })}
      options={[{ value: 'all', label: 'Any maker' }, ...makers.map((m) => ({ value: m.code, label: `${m.name} (${m.count})` }))]}
    />
  )
  const sortControl = <Select label="Sort" value={sort} onChange={(v) => set({ sort: v === 'newest' ? '' : v })} options={SORT_CHOICES} />

  const total = view === 'pledges' ? pledges.length : items.length
  const shown = view === 'pledges' ? shownPledges.length : shownItems.length
  const noun = view === 'pledges' ? pledgeCount : itemCount
  const left = shownItems.length - limit

  return (
    <div className="space-y-8">
      <PageHeader
        title="Hangar"
        description={empty
          ? 'Every pledge in your RSI hangar and what is in it.'
          : `${itemCount(items.length)} in ${pledgeCount(pledges.length)}.`}
      />

      <AccountFilter accounts={rsiAccounts} filter={accountFilter} />
      {!empty && <SyncStalenessBanner accountIds={accountFilter.active ? accountFilter.selectedIds : null} />}

      {empty ? (
        <EmptyState
          title="Your hangar is empty"
          description="Sync your hangar to see your pledges and everything in them here."
          action={<LinkButton to="/sync-import" variant="primary">Sync your hangar</LinkButton>}
        />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Segmented label="Show the hangar as" options={VIEWS} value={view} onChange={(v) => set({ view: v === 'pledges' ? '' : v })} />
            {meltKnown && <Segmented label="Show values as" options={VALUE_MODES} value={valueMode} onChange={setValueMode} />}
          </div>

          {meltKnown && (
            <KeyNumbers
              items={[
                {
                  label: 'Meltable without giving up a ship',
                  value: <PrivacyMask value={meltSummary.keepShipsCents / 100}>{dollars(meltSummary.keepShipsCents)}</PrivacyMask>,
                },
                {
                  label: `Meltable in total, across ${meltSummary.meltablePledges} of ${pledgeCount(meltSummary.pledges)}`,
                  value: <PrivacyMask value={meltSummary.meltCents / 100}>{dollars(meltSummary.meltCents)}</PrivacyMask>,
                },
              ]}
            />
          )}

          <div role="group" aria-label="Item kind" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
            <Pill selected={kindFilter === 'all'} onClick={() => set({ kind: '' })} className="shrink-0">
              All <span className="text-ink-muted">{items.length.toLocaleString('en-US')}</span>
            </Pill>
            {kinds.map((k) => (
              <Pill key={k} selected={kindFilter === k} onClick={() => set({ kind: k })} className="shrink-0">
                {kindLabel(k)} <span className="text-ink-muted">{counts[k].toLocaleString('en-US')}</span>
              </Pill>
            ))}
          </div>

          <div className="space-y-4">
            <SearchField
              label="Search your hangar"
              placeholder="Item, pledge, maker or serial"
              value={search}
              onChange={(v) => set({ q: v })}
              className="w-full sm:max-w-md"
            />
            <FilterBar filters={filterControls} sort={sortControl} activeCount={mfrFilter !== 'all' ? 1 : 0} />
          </div>

          <p className="text-sm text-ink-muted" aria-live="polite">
            {shown === total ? noun(total) : `${shown.toLocaleString('en-US')} of ${noun(total)}`}
          </p>

          {shown === 0 ? (
            <EmptyState
              title="Nothing matches"
              description="Try a different search, or clear the filters to see your whole hangar."
              action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
            />
          ) : view === 'pledges' ? (
            <ul aria-label="Your pledges" className="space-y-3">
              {shownPledges.map((p) => (
                <li key={p.id}><PledgeRow pledge={p} isMelt={melt} accounts={rsiAccounts} /></li>
              ))}
            </ul>
          ) : (
            <div className="space-y-6">
              <ul aria-label="Your items" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {shownItems.slice(0, limit).map((item) => (
                  <ItemTile
                    key={item.id}
                    item={item}
                    pledgeTitle={pledgeById.get(item.pledge_id)?.title}
                    valueText={itemValueText(item, meltStates.get(item.id), melt, pledgeById.get(item.pledge_id)?.items.length)}
                    accounts={rsiAccounts}
                  />
                ))}
              </ul>
              {left > 0 && (
                <Button variant="secondary" onClick={() => setMore({ key: listKey, count: limit + PAGE_SIZE })}>
                  {`Show ${Math.min(left, PAGE_SIZE).toLocaleString('en-US')} more`}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
