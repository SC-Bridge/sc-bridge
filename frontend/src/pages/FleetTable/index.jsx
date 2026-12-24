import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useFleet, useFleetLoaners, useUserOrgs, useStatus, useRsiAccounts, bulkSetVisibility, deleteIngameShip, clearIngameShips } from '../../hooks/useAPI'
import AccountFilter from '../../components/AccountFilter'
import CommunityTools from '../../components/CommunityTools'
import PrivacyMask from '../../components/PrivacyMask'
import ShareFleetBanner from '../../components/ShareFleetBanner'
import SyncStalenessBanner from '../../components/SyncStalenessBanner'
import useAccountFilter from '../../hooks/useAccountFilter'
import useValueMode from '../../hooks/useValueMode'
import { accountName } from '../../lib/accounts'
import { groupFleetByPledge, fleetValueTotals } from '../../lib/fleetGrouping'
import Button from '../../ui/Button'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import FilterBar from '../../ui/FilterBar'
import LinkButton from '../../ui/LinkButton'
import LoadingState from '../../ui/LoadingState'
import Menu from '../../ui/Menu'
import PageHeader from '../../ui/PageHeader'
import Pill from '../../ui/Pill'
import SearchField from '../../ui/SearchField'
import Segmented from '../../ui/Segmented'
import Select from '../../ui/Select'
import AddIngameShipModal from '../AddIngameShipModal'
import FleetLineup from './FleetLineup'
import FleetShipRow, { VISIBILITY_OPTIONS } from './FleetShipRow'
import {
  CATEGORIES, SORT_CHOICES, VIEW_KEY, categoryCounts, filterRows, packCounts as countPacks, packOptions,
  readView, rowCategory, rowKey, sortRows,
} from './fleetList'

export { rowCategory }

const VIEWS = [{ value: 'list', label: 'List' }, { value: 'lineup', label: 'Line-up' }]
const VALUE_MODES = [{ value: 'pledge', label: 'Pledge' }, { value: 'melt', label: 'Melt' }]
const ships = (n) => `${n.toLocaleString()} ${n === 1 ? 'ship' : 'ships'}`
const dollars = (cents) => `$${Math.round(cents / 100).toLocaleString()}`
const store = typeof localStorage === 'undefined' ? null : localStorage

/**
 * /fleet (UX overhaul plan 41): every ship the player owns, plus loaners
 * their concept ships give them, as a list they can sort and filter or as a
 * line-up at true size. The view is kept in ?view and remembered in
 * localStorage; filters and sort stay in the address as before.
 */
export default function FleetTable() {
  const { data: fleet, loading, error, refetch } = useFleet()
  const { data: loaners } = useFleetLoaners()
  const { data: orgsData } = useUserOrgs()
  const { data: appStatus } = useStatus()
  const { data: rsiAccountsData } = useRsiAccounts({ skip: !appStatus?.features?.multiAccount })
  const rsiAccounts = rsiAccountsData?.accounts
  const [searchParams, setSearchParams] = useSearchParams()
  const { isMelt, valueMode, setValueMode } = useValueMode()

  const view = readView(searchParams, store)
  const sortKey = searchParams.get('sort') || 'vehicle_name'
  const sortDir = searchParams.get('dir') || 'asc'
  const f = {
    filter: searchParams.get('filter') || '',
    size: searchParams.get('size') || 'all',
    category: searchParams.get('category') || 'all',
    tag: searchParams.get('tag') || 'all',
    pack: searchParams.get('pack') || 'all',
  }

  function set(patch) {
    setSearchParams((prev) => {
      for (const [k, v] of Object.entries(patch)) {
        if (!v || v === 'all') prev.delete(k)
        else prev.set(k, v)
      }
      return prev
    }, { replace: true })
  }

  function chooseView(next) {
    store?.setItem(VIEW_KEY, next)
    set({ view: next })
  }

  // Owned ships and derived loaners in one list. The account filter narrows
  // both before search, sorting and totals.
  const accountFilter = useAccountFilter(rsiAccounts)
  const combined = useMemo(
    () => [...(fleet || []), ...(loaners || [])].filter((v) => accountFilter.matches(v.rsi_account_id)),
    [fleet, loaners, accountFilter.matches],
  )
  const counts = useMemo(() => categoryCounts(combined), [combined])
  const inOrgs = !!(orgsData?.orgs?.length > 0)

  // Tags live on owned fleet rows only; loaners have no fleet id.
  const allTags = useMemo(() => {
    const s = new Set()
    for (const v of fleet || []) for (const t of v.tags || []) s.add(t)
    return [...s].sort((a, b) => a.localeCompare(b))
  }, [fleet])
  const sizes = useMemo(() => [...new Set(combined.map((v) => v.size_label || 'Unknown'))].sort(), [combined])
  const packCounts = useMemo(() => countPacks(fleet || []), [fleet])
  const packs = useMemo(() => packOptions(fleet || [], packCounts), [fleet, packCounts])

  // A fleet is tens of rows: filtering and sorting on each render is cheap.
  const sorted = sortRows(filterRows(combined, f), sortKey, sortDir)

  // What the fleet is worth for the selected accounts, not narrowed by the
  // search. Grouping by pledge first stops a pack being counted once per ship.
  const totals = useMemo(() => {
    const groups = groupFleetByPledge(combined).filter((g) => g.kind === 'pledge')
    const { pledgeCents, meltCents } = fleetValueTotals(groups)
    return { pledgeCents, meltCents, pledges: groups.length, meltablePledges: groups.filter((g) => g.meltable).length }
  }, [combined])
  // No reclaimable flag anywhere means no pledge rows to read it from: the
  // choice is hidden rather than offering a view that says $0.
  const meltKnown = combined.some((v) => v?.pledge_is_reclaimable != null)
  const melt = isMelt && meltKnown

  // In-game ships (added by hand; cleared after a wipe). The clear follows
  // the account filter: its count and question cover only those accounts.
  const [addingIngame, setAddingIngame] = useState(false)
  const [ingameBusy, setIngameBusy] = useState(false)
  const narrowedByAccount = accountFilter.active && !accountFilter.isAll
  const ingameCount = (fleet || []).filter((v) => rowCategory(v) === 'ingame' && accountFilter.matches(v.rsi_account_id)).length
  const selectedAccountNames = (rsiAccounts || []).filter((a) => accountFilter.selectedIds.has(a.id)).map(accountName).join(', ')

  async function handleDeleteIngame(id) {
    if (ingameBusy) return
    setIngameBusy(true)
    try { await deleteIngameShip(id); refetch() } catch (err) { console.error('[fleet] removing the in-game ship failed', err) } finally { setIngameBusy(false) }
  }

  async function handleClearIngame() {
    if (ingameBusy || ingameCount === 0) return
    if (!window.confirm(`Remove all ${ingameCount} in-game-purchased ship${ingameCount === 1 ? '' : 's'} ${accountFilter.active ? `from ${selectedAccountNames}` : 'from your fleet'}? (Pledged ships are unaffected.)`)) return
    setIngameBusy(true)
    try { await clearIngameShips(accountFilter.apiParam); refetch() } catch (err) { console.error('[fleet] clearing in-game ships failed', err) } finally { setIngameBusy(false) }
  }

  // "Set for every ship" keeps the previous visibility for five seconds so it
  // can be undone; a second change cancels the pending dismiss.
  const [bulkUndo, setBulkUndo] = useState(null)
  const [bulkBusy, setBulkBusy] = useState(false)

  async function handleBulkVisibility(value) {
    if (!fleet || fleet.length === 0 || bulkBusy) return
    const snapshot = fleet.map((s) => ({ id: s.id, org_visibility: s.org_visibility || 'private' }))
    setBulkBusy(true)
    try {
      await bulkSetVisibility({ mode: 'all', org_visibility: value })
      await refetch()
      if (bulkUndo?.timerId) clearTimeout(bulkUndo.timerId)
      const timerId = setTimeout(() => setBulkUndo(null), 5000)
      setBulkUndo({ applied: value, count: snapshot.length, snapshot, timerId })
    } catch (err) {
      console.error('[fleet] bulk visibility failed', err)
    } finally {
      setBulkBusy(false)
    }
  }

  async function handleBulkUndo() {
    if (!bulkUndo || bulkBusy) return
    clearTimeout(bulkUndo.timerId)
    setBulkBusy(true)
    try {
      await bulkSetVisibility({ mode: 'entries', entries: bulkUndo.snapshot })
      await refetch()
    } catch (err) {
      console.error('[fleet] bulk undo failed', err)
    } finally {
      setBulkBusy(false)
      setBulkUndo(null)
    }
  }

  useEffect(() => () => { if (bulkUndo?.timerId) clearTimeout(bulkUndo.timerId) }, [bulkUndo])
  useEffect(() => { if (error) console.error('[fleet] the fleet did not load', error) }, [error])

  if (loading) return <LoadingState label="Loading your fleet" />
  if (error) {
    return <ErrorState title="Your fleet didn't load" description="Check your connection and try again." onRetry={refetch} />
  }

  const clearFilters = () => set({ filter: '', size: '', pack: '', category: '', tag: '' })
  const activeCount = [f.size, f.pack, f.tag].filter((v) => v !== 'all').length
  const filters = (
    <>
      {sizes.length > 1 && (
        <Select label="Size" value={f.size} onChange={(v) => set({ size: v })} options={[{ value: 'all', label: 'Any size' }, ...sizes.map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))]} />
      )}
      {packs.length > 0 && (
        <Select label="Pack" value={f.pack} onChange={(v) => set({ pack: v })} options={[{ value: 'all', label: 'Any pack' }, ...packs]} />
      )}
      {allTags.length > 0 && (
        <Select label="Tag" value={f.tag} onChange={(v) => set({ tag: v })} options={[{ value: 'all', label: 'Any tag' }, ...allTags.map((t) => ({ value: t, label: t }))]} />
      )}
    </>
  )
  const sort = view === 'list' && (
    <Select
      label="Sort"
      value={`${sortKey}-${sortDir}`}
      onChange={(v) => {
        const [s, d] = v.split('-')
        set({ sort: s, dir: d })
      }}
      options={SORT_CHOICES}
    />
  )

  const empty = combined.length === 0

  return (
    <div className="space-y-8">
      <PageHeader
        title="Fleet"
        description={empty ? 'Every ship you own, from your RSI hangar.' : `${ships(combined.length)} in your fleet.`}
        actions={(
          <>
            <Button variant="secondary" onClick={() => setAddingIngame(true)} title="Add a ship you bought in game with aUEC">Add In-Game ship</Button>
            {ingameCount > 0 && (
              <Button variant="quiet" onClick={handleClearIngame} disabled={ingameBusy} title="Remove every ship bought in game, for example after a server wipe">
                Clear In-Game ({ingameCount})
              </Button>
            )}
          </>
        )}
      />

      {addingIngame && <AddIngameShipModal onClose={() => setAddingIngame(false)} onAdded={refetch} />}

      <AccountFilter accounts={rsiAccounts} filter={accountFilter} />
      <SyncStalenessBanner accountIds={accountFilter.active ? accountFilter.selectedIds : null} />
      <ShareFleetBanner />

      {bulkUndo && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-card p-4">
          <p className="text-base text-ink">
            Set {ships(bulkUndo.count)} to {VISIBILITY_OPTIONS.find((o) => o.value === bulkUndo.applied)?.label || bulkUndo.applied}.
          </p>
          <Button variant="secondary" onClick={handleBulkUndo} disabled={bulkBusy}>Undo</Button>
        </div>
      )}

      {empty ? (
        <EmptyState
          title="Your fleet is empty"
          description="Sync your hangar to see your ships, their insurance and their pledges here."
          action={<LinkButton to="/sync-import" variant="primary">Sync your hangar</LinkButton>}
        />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Segmented label="Show the fleet as" options={VIEWS} value={view} onChange={chooseView} />
            {meltKnown && <Segmented label="Show values as" options={VALUE_MODES} value={valueMode} onChange={setValueMode} />}
          </div>

          {meltKnown && (
            <p className="text-base text-ink-muted">
              {melt ? (
                <>
                  <span className="font-semibold text-ink"><PrivacyMask value={totals.meltCents / 100}>{dollars(totals.meltCents)}</PrivacyMask></span>
                  {' '}meltable across {totals.meltablePledges} of {totals.pledges} pledges holding ships
                </>
              ) : (
                <>
                  <span className="font-semibold text-ink"><PrivacyMask value={totals.pledgeCents / 100}>{dollars(totals.pledgeCents)}</PrivacyMask></span>
                  {' '}pledged across {totals.pledges} pledges holding ships
                </>
              )}
            </p>
          )}

          <div role="group" aria-label="Ship category" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
            {CATEGORIES.map(({ key, label }) => (
              <Pill key={key} selected={f.category === key} onClick={() => set({ category: key })} className="shrink-0">
                {label} <span className="text-ink-muted">{counts[key] ?? 0}</span>
              </Pill>
            ))}
          </div>

          <div className="space-y-4">
            <SearchField
              label="Search your fleet"
              placeholder="Ship, name, maker or pack"
              value={f.filter}
              onChange={(v) => set({ filter: v })}
              className="w-full sm:max-w-md"
            />
            <FilterBar filters={filters} sort={sort} activeCount={activeCount} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-muted" aria-live="polite">
              {sorted.length === combined.length ? ships(combined.length) : `${sorted.length.toLocaleString()} of ${ships(combined.length)}`}
            </p>
            {view === 'list' && fleet?.length > 0 && (
              <Menu
                trigger={<Button variant="quiet" disabled={bulkBusy}>Set org visibility for every ship</Button>}
                items={VISIBILITY_OPTIONS.map((o) => ({
                  id: o.value,
                  label: `${o.label}${narrowedByAccount ? ', on every account' : ''}`,
                  onSelect: () => handleBulkVisibility(o.value),
                }))}
              />
            )}
          </div>

          {sorted.length === 0 ? (
            <EmptyState
              title="No ship matches"
              description="Try a different search, or clear the filters to see your whole fleet."
              action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
            />
          ) : view === 'lineup' ? (
            <FleetLineup ships={sorted} />
          ) : (
            <ul aria-label="Your ships" className="space-y-4">
              {sorted.map((v, i) => (
                <FleetShipRow
                  key={rowKey(v, i)}
                  v={v}
                  accounts={rsiAccounts}
                  inOrgs={inOrgs}
                  isMelt={melt}
                  packSize={v.pledge_id ? packCounts.get(v.pledge_id) || 1 : 1}
                  onChanged={refetch}
                  onFilterTag={(tag) => set({ tag })}
                  onFilterPack={(pack) => set({ pack })}
                  onDeleteIngame={handleDeleteIngame}
                  ingameBusy={ingameBusy}
                />
              ))}
            </ul>
          )}
        </div>
      )}

      <CommunityTools />
    </div>
  )
}
