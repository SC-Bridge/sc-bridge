// /mining on the Showroom kit (UX overhaul plan 35): the mining guide's
// landing page. Kit Tabs in ?tab (ores, the default, locations, equipment,
// calculator, compositions, refining); switching tab keeps only the search.
// Elements and places are LinkLists, equipment is tiles, rock types open to
// their elements, refining is a table. Search ?q, ?system, ?type (category,
// kind of place or kind of equipment, matched in any case so old links such
// as ?type=ore still open) and ?size stay in the address. The rock calculator
// keeps its own look until plan 37.
import { Link, useSearchParams } from 'react-router-dom'
import { useMining } from '../../hooks/useAPI'
import useAddressFilters from '../../hooks/useAddressFilters'
import PageHeader from '../../ui/PageHeader'
import Tabs from '../../ui/Tabs'
import SearchField from '../../ui/SearchField'
import FilterBar from '../../ui/FilterBar'
import Select from '../../ui/Select'
import Button from '../../ui/Button'
import LinkList from '../../ui/LinkList'
import Tile from '../../ui/Tile'
import { lineUpNumbers } from '../../ui/showroomNumbers'

// Lasers, modules and gadgets each line their numbers up.
const EQUIPMENT_SLOTS = { groupOf: (t) => t.kind, where: 'Equipment' }
import Disclosure from '../../ui/Disclosure'
import DataTable from '../../ui/DataTable'
import Pagination from '../../ui/Pagination'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import { focusRing } from '../../ui/focusRing'
import RockCalculator from './RockCalculator'
import {
  DEFAULTS, TABS, elementRows, locationRows, equipmentRows, compositionRows, refiningRows,
  filterElements, filterLocations, filterEquipment, filterCompositions, filterRefining, miningOptions, chosen,
} from './miningList'

const DESCRIPTION = 'What you can mine, where to find it and the gear to mine it with. Open an element, a place or a piece of equipment for the detail.'
const PAGE_SIZE = 50
const link = `rounded text-accent underline-offset-4 hover:underline ${focusRing}`
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`

const SEARCH_LABEL = {
  ores: 'Search elements', locations: 'Search places', equipment: 'Search equipment',
  compositions: 'Search rock types', refining: 'Search refining processes',
}
const NOUN = {
  ores: ['element', 'elements'], locations: ['place', 'places'], equipment: ['piece of equipment', 'pieces of equipment'],
  compositions: ['rock type', 'rock types'], refining: ['process', 'processes'],
}
const ELEMENT_COLUMNS = [
  { key: 'element', label: 'Element' },
  { key: 'share', label: 'Share of the rock', align: 'right' },
  { key: 'chance', label: 'Chance', align: 'right' },
]
const SCALED_COLUMNS = [...ELEMENT_COLUMNS, { key: 'quality', label: 'Quality scale', align: 'right' }]
const REFINING_COLUMNS = [
  { key: 'name', label: 'Process' },
  { key: 'speed', label: 'Speed' },
  { key: 'quality', label: 'Yield' },
]

function Compositions({ rows, page, onPage }) {
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const current = Math.min(Math.max(1, page), pageCount)
  const shown = rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
  return (
    <div className="space-y-4">
      <ul aria-label="Rock types" className="space-y-2">
        {shown.map((r) => (
          <li key={r.key}>
            <Disclosure summary={r.name} detail={`${r.rockType}. ${plural(r.elements.length, 'element')}`}>
              {r.elements.length ? (
                <DataTable
                  label={`${r.name} elements`}
                  columns={r.scaled ? SCALED_COLUMNS : ELEMENT_COLUMNS}
                  rows={r.elements.map((e) => ({
                    key: e.key,
                    element: e.to ? <Link to={e.to} className={link}>{e.name}</Link> : e.name,
                    share: e.share,
                    chance: e.chance,
                    quality: e.quality,
                  }))}
                />
              ) : (
                <p className="text-sm text-ink-muted">The game data lists no elements for this rock type.</p>
              )}
            </Disclosure>
          </li>
        ))}
      </ul>
      {pageCount > 1 && <Pagination page={current} pageCount={pageCount} onChange={onPage} label="Rock type pages" />}
    </div>
  )
}

export default function Mining() {
  const { data, loading, error, refetch } = useMining()
  const { values: f, set } = useAddressFilters(DEFAULTS)
  const [, setParams] = useSearchParams()
  const tab = TABS.some((t) => t.id === f.tab) ? f.tab : 'ores'

  // A new tab keeps only the search: the other tabs' filters, and the rock
  // calculator's own address (?ship, ?l, …), stay behind.
  function changeTab(id) {
    const next = new URLSearchParams()
    if (id !== DEFAULTS.tab) next.set('tab', id)
    if (f.q) next.set('q', f.q)
    setParams(next)
    window.scrollTo(0, 0)
  }

  function panel(id) {
    if (id === 'calculator') return <RockCalculator data={data} />
    const opts = miningOptions(data)
    const system = chosen(opts.systems, f.system)
    let filters = null
    let active = 0
    let list
    let view
    if (id === 'ores') {
      const type = chosen(opts.categories, f.type)
      active = [system, type].filter((v) => v !== 'all').length
      filters = (
        <>
          <Select label="System" value={system} onChange={(v) => set({ system: v })} options={opts.systems} />
          <Select label="Category" value={type} onChange={(v) => set({ type: v })} options={opts.categories} />
        </>
      )
      list = filterElements(elementRows(data), { ...f, system, type })
      view = <LinkList label="Elements" items={list.map((r) => r.item)} />
    } else if (id === 'locations') {
      const type = chosen(opts.locationTypes, f.type)
      active = [system, type].filter((v) => v !== 'all').length
      filters = (
        <>
          <Select label="System" value={system} onChange={(v) => set({ system: v })} options={opts.systems} />
          <Select label="Kind of place" value={type} onChange={(v) => set({ type: v })} options={opts.locationTypes} />
        </>
      )
      list = filterLocations(locationRows(data), { ...f, system, type })
      view = <LinkList label="Places" items={list.map((r) => r.item)} />
    } else if (id === 'equipment') {
      const type = chosen(opts.kinds, f.type)
      const size = chosen(opts.sizes, f.size)
      active = [type, size].filter((v) => v !== 'all').length
      filters = (
        <>
          <Select label="Kind" value={type} onChange={(v) => set({ type: v })} options={opts.kinds} />
          <Select label="Size" value={size} onChange={(v) => set({ size: v })} options={opts.sizes} />
        </>
      )
      list = filterEquipment(equipmentRows(data), { ...f, type, size })
      view = (
        <ul aria-label="Equipment" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {lineUpNumbers(list, EQUIPMENT_SLOTS).map(({ key, ...t }) => <li key={key}><Tile className="h-full" {...t} /></li>)}
        </ul>
      )
    } else if (id === 'compositions') {
      list = filterCompositions(compositionRows(data), f)
      view = <Compositions rows={list} page={Number(f.page) || 1} onPage={(p) => { set({ page: String(p) }); window.scrollTo(0, 0) }} />
    } else {
      list = filterRefining(refiningRows(data), f)
      view = <DataTable label="Refining processes" columns={REFINING_COLUMNS} rows={list} />
    }

    const [one, many] = NOUN[id]
    const clear = () => set({ q: '', system: '', type: '', size: '', page: '' })
    return (
      <div className="space-y-5 pt-5">
        <div className="space-y-4">
          <SearchField label={SEARCH_LABEL[id]} value={f.q} onChange={(v) => set({ q: v, page: '' }, { replace: true })} className="w-full sm:max-w-sm" />
          {filters && <FilterBar filters={filters} activeCount={active} />}
        </div>
        <p className="text-sm text-ink-muted" aria-live="polite">{plural(list.length, one, many)}</p>
        {list.length === 0 ? (
          <EmptyState
            title={`No ${one} matches`}
            description="Try a different search, or clear the filters."
            action={<Button variant="secondary" onClick={clear}>Clear filters</Button>}
          />
        ) : view}
      </div>
    )
  }

  let body
  if (error && !data) {
    console.error('[mining] guide failed to load', error)
    body = <ErrorState title="The mining guide didn't load" description="Check your connection, then try again." onRetry={refetch} />
  } else if (loading || !data) {
    body = <LoadingState shape={tab === 'equipment' ? 'grid' : 'list'} label="Loading mining data" />
  } else {
    body = (
      <Tabs
        label="Mining guide"
        value={tab}
        onChange={changeTab}
        tabs={TABS.map((t) => ({ ...t, content: t.id === tab ? panel(t.id) : null }))}
      />
    )
  }

  return (
    <div className="space-y-8">
      <PageHeader title="Mining" description={DESCRIPTION} />
      {body}
    </div>
  )
}
