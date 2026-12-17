import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useComponents } from '../../hooks/useAPI'
import PageHeader from '../../ui/PageHeader'
import Tabs from '../../ui/Tabs'
import SearchField from '../../ui/SearchField'
import FilterBar from '../../ui/FilterBar'
import Select from '../../ui/Select'
import Button from '../../ui/Button'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import {
  COMPONENT_TYPES, getTypeConfig, keyColumns, defaultSort, sortOptions, sortComponents,
  searchComponents, filtersFor, filterOptions, applyFilters, activeFilterCount,
} from './componentsConfig'
import ComponentTable from './ComponentTable'
import ComponentSheet from './ComponentSheet'
import CompareBar from './CompareBar'
import useCompareSelection from './useCompareSelection'

// Ship components as a Showroom page (UX overhaul plan 20): the eight types as
// tabs at /components/:type, one table of key numbers each. Address
// parameters: q, sort, dir, f_<filter> and fx_<filter> (comma lists).

function FilterSelect({ dim, items, params, onChange }) {
  const options = filterOptions(items, dim)
  if (options.length < 2) return null
  const raw = params.get(`f_${dim.key}`) || ''
  // An older link may keep several values; show them as one choice.
  const extra = raw && !options.some((o) => o.value === raw)
    ? [{ value: raw, label: raw.includes(',') ? `${raw.split(',').length} chosen` : raw }]
    : []
  return (
    <Select
      label={dim.label}
      value={raw}
      onChange={onChange}
      options={[{ value: '', label: dim.all }, ...extra, ...options]}
      className="w-full md:w-48"
    />
  )
}

function TypePanel({ config, params, update }) {
  const { data, loading, error, refetch } = useComponents(config.apiType)
  const compare = useCompareSelection(config.apiType)
  const [openId, setOpenId] = useState(null)
  const all = useMemo(() => data?.components ?? [], [data])
  const noun = config.label.toLowerCase()

  const columns = keyColumns(config.apiType)
  const dims = filtersFor(config.apiType)
  const fallback = defaultSort(config.apiType)
  const sort = { key: params.get('sort') || fallback.key, dir: params.get('dir') === 'asc' ? 'asc' : (params.get('sort') ? 'desc' : fallback.dir) }
  const q = params.get('q') || ''

  const shown = useMemo(
    () => sortComponents(applyFilters(searchComponents(all, q), dims, params), sort.key, sort.dir),
    [all, q, dims, params, sort.key, sort.dir],
  )

  if (loading && !data) return <LoadingState shape="list" label="Loading components" />
  if (error || !data) {
    if (error) console.error('[components] list failed', error)
    return <ErrorState title="The component list didn't load" description="Check your connection, then try again." onRetry={refetch} />
  }

  function sortBy(key) {
    if (key === sort.key) update({ sort: key, dir: sort.dir === 'desc' ? 'asc' : 'desc' })
    else update({ sort: key, dir: key === 'name' ? 'asc' : 'desc' })
  }

  function clearFilters() {
    const changes = { q: null }
    for (const d of dims) { changes[`f_${d.key}`] = null; changes[`fx_${d.key}`] = null }
    update(changes)
  }

  const filters = dims.map((dim) => (
    <FilterSelect
      key={dim.key}
      dim={dim}
      items={all}
      params={params}
      onChange={(v) => update({ [`f_${dim.key}`]: v, [`fx_${dim.key}`]: null })}
    />
  ))
  const options = sortOptions(columns)
  const sortValue = `${sort.key}:${sort.dir}`
  const sortControl = (
    <Select
      label="Sort by"
      value={sortValue}
      onChange={(v) => { const [key, dir] = v.split(':'); update({ sort: key, dir }) }}
      options={options.some((o) => o.value === sortValue) ? options : [...options, { value: sortValue, label: 'Column order' }]}
      className="w-full md:w-60"
    />
  )
  const open = all.find((c) => c.id === openId) ?? null
  const chosen = compare.selected.map((id) => all.find((c) => c.id === id)).filter(Boolean)

  return (
    <div className={`space-y-4 ${compare.count > 0 ? 'pb-24' : ''}`}>
      <SearchField label={`Search ${noun}`} placeholder="Search by name or maker" value={q} onChange={(v) => update({ q: v }, { replace: true })} className="max-w-md" />
      <FilterBar filters={filters} sort={sortControl} activeCount={activeFilterCount(dims, params)} />
      <p className="text-sm text-ink-muted">{shown.length} of {all.length} {noun}</p>

      {shown.length === 0 ? (
        <EmptyState
          title={`No ${noun} match`}
          description="Try a different search, or clear the filters to see them all."
          action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
        />
      ) : (
        <ComponentTable
          components={shown}
          columns={columns}
          label={config.label}
          sort={sort}
          onSort={sortBy}
          onOpen={(c) => setOpenId(c.id)}
          isSelected={compare.isSelected}
          onToggleCompare={compare.toggle}
          compareCount={compare.count}
          maxCompare={compare.MAX_COMPARE}
        />
      )}

      <ComponentSheet
        item={open}
        apiType={config.apiType}
        selected={open ? compare.isSelected(open.id) : false}
        canAdd={!compare.maxReached}
        onToggleCompare={compare.toggle}
        onClose={() => setOpenId(null)}
      />
      <CompareBar
        items={chosen}
        max={compare.MAX_COMPARE}
        label={config.label}
        apiType={config.apiType}
        onRemove={compare.toggle}
        onClear={compare.clear}
      />
    </div>
  )
}

export default function Components() {
  const { type: slug } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const config = getTypeConfig(slug)

  if (!config) return <Navigate to="/components/weapons" replace />

  // Each filter or sort change is its own history entry; typing replaces it.
  function update(changes, { replace = false } = {}) {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(changes)) {
        if (v === null || v === '') next.delete(k)
        else next.set(k, v)
      }
      return next
    }, { replace })
  }

  const tabs = Object.entries(COMPONENT_TYPES).map(([id, t]) => ({
    id,
    label: t.label,
    content: id === slug ? <TypePanel key={id} config={config} params={params} update={update} /> : null,
  }))

  return (
    <div className="space-y-8">
      <PageHeader title="Ship components" description="Compare the parts that fit a ship, one type at a time, by their key numbers." />
      <Tabs label="Component type" tabs={tabs} value={slug} onChange={(id) => navigate(`/components/${id}`)} />
    </div>
  )
}
