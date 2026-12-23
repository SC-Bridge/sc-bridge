// /missions on the Showroom kit (UX overhaul plan 31): missions and NPC
// contracts in one list a player filters by faction, type and pay, with the
// factions and reputations as tabs. Every filter, the sort, the page and the
// tab are kept in the address; old links (?cat, ?giver, ?guild, ?rep, ?type,
// ?source, ?highlight, ?group=0) keep working. ?highlight=<contract id> or
// m-<mission id> (plan 32: a faction page's links) opens that row; when it is
// a template, templates show.
import { useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAPI, useContracts, useMissionGivers } from '../../hooks/useAPI'
import useAddressFilters from '../../hooks/useAddressFilters'
import PageHeader from '../../ui/PageHeader'
import KeyNumbers from '../../ui/KeyNumbers'
import Tabs from '../../ui/Tabs'
import SearchField from '../../ui/SearchField'
import FilterBar from '../../ui/FilterBar'
import Select from '../../ui/Select'
import Checkbox from '../../ui/Checkbox'
import Button from '../../ui/Button'
import Pagination from '../../ui/Pagination'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import MissionRow from './MissionRow'
import MissionFactions from './MissionFactions'
import MissionReputation from './MissionReputation'
import {
  DEFAULTS, PAY_OPTIONS, SORT_OPTIONS, missionEntries, foldVariants, filterMissions, filterOptions, linkedFilters,
  pageOf, groupByGiver, sortChoice, missionNumbers, plural, highlightedRow,
} from './missionsList'
import { factionSlugsOf } from './missionPages'

const DESCRIPTION = 'Missions from the mission board and service beacons, and contracts from NPCs. Open one to see what it pays, needs and changes.'
const VIEWS = ['all', 'factions', 'reputation']

function MissionList({ rows, ctx, f, set, activeCount, highlight, factions }) {
  const options = filterOptions(rows, f)
  const shown = filterMissions(rows, f)
  const templates = rows.filter((r) => r.is_template).length
  const total = rows.length - (f.templates ? 0 : templates)
  const grouped = f.group === '1'
  const { page, count, rows: pageRows } = pageOf(shown, f, highlight)
  const linked = linkedFilters(f)
  const choose = (changes) => set({ ...changes, page: '' })
  const clear = () => choose({ giver: '', cat: '', pay: '', source: '', type: '', rep: '', guild: '', q: '' })

  useEffect(() => {
    if (!highlight) return
    // The row's top under the sticky header (scroll-mt): an open row can be
    // taller than the screen, and centring it hid its title.
    document.getElementById(`mission-${highlight}`)?.scrollIntoView({ block: 'start' })
  }, [highlight])

  const filters = (
    <>
      <Select label="Faction" value={f.giver} onChange={(v) => choose({ giver: v })} options={options.givers} />
      <Select label="Type" value={options.kindValue} onChange={(v) => choose({ cat: v })} options={options.kinds} />
      <Select label="Pays at least" value={f.pay} onChange={(v) => choose({ pay: v })} options={PAY_OPTIONS} />
      {options.sources && <Select label="Source" value={f.source} onChange={(v) => choose({ source: v })} options={options.sources} />}
    </>
  )
  const sort = (
    <Select
      label="Sort"
      value={sortChoice(f).value}
      onChange={(v) => {
        const [s, d] = v.split('-')
        choose({ sort: s, dir: s === 'name' && d === 'asc' ? '' : d })
      }}
      options={SORT_OPTIONS}
    />
  )

  const item = (r, hideGiver) => (
    <li key={r.id} id={`mission-${r.id}`} className="scroll-mt-32">
      <MissionRow row={r} ctx={ctx} rep={f.rep} hideGiver={hideGiver} factions={factions} open={r.id === highlight} />
    </li>
  )

  return (
    <div className="space-y-5">
      <div className="space-y-4">
        <SearchField label="Search missions" value={f.q} onChange={(v) => set({ q: v, page: '' }, { replace: true })} className="w-full sm:max-w-sm" />
        <FilterBar filters={filters} sort={sort} activeCount={activeCount} />
      </div>
      <div className="flex flex-wrap gap-x-6">
        <Checkbox label="Group by faction" checked={grouped} onChange={(on) => choose({ group: on ? '1' : '' })} />
        {templates > 0 && (
          <Checkbox label={`Show ${plural(templates, 'template')}`} checked={f.templates === '1'} onChange={(on) => choose({ templates: on ? '1' : '' })} />
        )}
      </div>
      {f.templates === '1' && (
        <p className="max-w-prose text-base text-ink-muted">
          Templates are missions the game fills in as it offers them. The parts it fills in are shown in [brackets].
        </p>
      )}
      {linked.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-base text-ink">Showing only missions {linked.join(' and ')}.</p>
          <Button variant="quiet" onClick={() => choose({ type: '', rep: '', guild: '' })}>Show all missions</Button>
        </div>
      )}
      <p className="text-sm text-ink-muted" aria-live="polite">
        {shown.length === total ? `${plural(total, 'mission and contract', 'missions and contracts')}` : `${shown.length.toLocaleString()} of ${plural(total, 'mission and contract', 'missions and contracts')}`}
      </p>
      {shown.length === 0 ? (
        <EmptyState
          title="No missions match"
          description="Nothing matches the search and filters. Clear them to see every mission."
          action={<Button variant="secondary" onClick={clear}>Clear filters</Button>}
        />
      ) : grouped ? (
        <div className="space-y-8">
          {groupByGiver(shown).map((g) => (
            <section key={g.key} className="space-y-3">
              <h3 className="text-lg font-semibold text-ink">
                {g.giver || 'No faction named'}
                <span className="ml-2 text-base font-normal text-ink-muted">{plural(g.rows.length, 'mission')}</span>
              </h3>
              <ul aria-label={`Missions from ${g.giver || 'no named faction'}`} className="space-y-2">
                {g.rows.map((r) => item(r, true))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <>
          <ul aria-label="Missions" className="space-y-2">{pageRows.map((r) => item(r, false))}</ul>
          <Pagination label="Pages of missions" page={page} pageCount={count} onChange={(n) => set({ page: n > 1 ? String(n) : '' })} />
        </>
      )}
    </div>
  )
}

export default function Missions() {
  const missions = useAPI('/gamedata/missions')
  const contracts = useContracts()
  const givers = useMissionGivers()
  const [params] = useSearchParams()
  const { values: f, set } = useAddressFilters(DEFAULTS)
  const view = VIEWS.includes(f.view) ? f.view : 'all'

  const rows = useMemo(
    () => foldVariants(missionEntries(contracts.data, missions.data)),
    [contracts.data, missions.data],
  )
  const ctx = missions.data
  const factions = useMemo(() => factionSlugsOf(givers.data), [givers.data])
  // The row a link opens. A template only shows with templates on.
  const target = highlightedRow(rows, params.get('highlight'))
  const listFilters = target?.is_template && !f.templates ? { ...f, templates: '1' } : f
  const error = missions.error || contracts.error
  const loading = missions.loading || contracts.loading

  let body
  if (error) {
    console.error('[missions] failed to load', missions.error || contracts.error)
    body = (
      <ErrorState
        title="Missions didn't load"
        description="Try again in a moment."
        onRetry={() => {
          if (missions.error) missions.refetch()
          if (contracts.error) contracts.refetch()
        }}
      />
    )
  } else if (loading || !missions.data) {
    body = <LoadingState shape="list" label="Loading missions" />
  } else {
    // The Filters button counts the filters it holds, not the search or sort.
    const filtersSet = ['giver', 'cat', 'pay', 'source'].filter((k) => f[k]).length
    body = (
      <>
        <KeyNumbers items={missionNumbers(rows)} />
        <Tabs
          label="Missions views"
          value={view}
          onChange={(v) => set({ view: v, page: '' })}
          tabs={[
            { id: 'all', label: 'Missions', content: <MissionList rows={rows} ctx={ctx} f={listFilters} set={set} activeCount={filtersSet} highlight={target?.id ?? null} factions={factions} /> },
            { id: 'factions', label: 'Factions', content: <MissionFactions givers={givers} q={f.q} onSearch={(v) => set({ q: v }, { replace: true })} /> },
            { id: 'reputation', label: 'Reputation', content: <MissionReputation givers={givers} rows={rows} /> },
          ]}
        />
      </>
    )
  }

  return (
    <div className="space-y-8">
      <PageHeader title="Missions and contracts" description={DESCRIPTION} />
      {body}
    </div>
  )
}
