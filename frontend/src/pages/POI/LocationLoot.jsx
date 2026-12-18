// A location's loot (UX overhaul plan 30): each container pool with how many
// times it rolls, its items linked to their item pages, and the chance to
// find each. A place off the star map passes `items` (the loot data's flat
// list, one chance per container) instead of `envelope`. Search, kind and
// quality are kept in the address. A long pool shows its first 60 items and
// a button for the rest.
import { useState } from 'react'
import SearchField from '../../ui/SearchField'
import Select from '../../ui/Select'
import FilterBar from '../../ui/FilterBar'
import Button from '../../ui/Button'
import EmptyState from '../../ui/EmptyState'
import ItemRows from './ItemRows'
import useAddressFilters from '../../hooks/useAddressFilters'
import { lootPools, containerLoot } from './locationFacts'
import { plural } from './locationsList'

const DEFAULTS = { q: '', kind: 'all', quality: 'all' }

const FIRST = 60

function PoolRows({ pool }) {
  const [all, setAll] = useState(false)
  const rows = all ? pool.items : pool.items.slice(0, FIRST)
  return (
    <>
      <div className="rounded-xl border border-line bg-surface-card px-4">
        <ItemRows
          label={pool.title}
          rows={rows.map((i) => ({
            ...i,
            detail: i.quality,
            values: [
              { label: 'Per roll', value: i.perRoll },
              { label: 'Per container', value: i.perContainer },
            ],
          }))}
        />
      </div>
      {pool.items.length > FIRST && (
        <Button variant="quiet" onClick={() => setAll((v) => !v)}>
          {all ? 'Show fewer' : `Show all ${pool.items.length.toLocaleString()}`}
        </Button>
      )}
    </>
  )
}

export default function LocationLoot({ envelope, items }) {
  const { values: f, set, activeCount } = useAddressFilters(DEFAULTS)
  const { pools, total, shown, kinds, qualities } = items ? containerLoot(items, f) : lootPools(envelope, f)
  const clear = () => set({ q: null, kind: null, quality: null })

  const filters = (
    <>
      <Select
        label="Kind"
        value={f.kind}
        onChange={(v) => set({ kind: v })}
        options={[{ value: 'all', label: 'Any kind' }, ...kinds]}
      />
      {qualities.length > 0 && (
        <Select
          label="Quality"
          value={f.quality}
          onChange={(v) => set({ quality: v })}
          options={[{ value: 'all', label: 'Any quality' }, ...qualities.map((x) => ({ value: x, label: x }))]}
        />
      )}
    </>
  )

  return (
    <div className="space-y-6">
      <p className="max-w-prose text-base text-ink-muted">
        {items
          ? 'Per container is the chance a container here holds the item.'
          : 'Each container here rolls its pool a set number of times. Per roll is the chance one roll gives the item; per container is the chance at least one roll does.'}
      </p>
      <div className="flex flex-col gap-4 md:flex-row md:items-end">
        <SearchField
          label="Search loot here"
          value={f.q}
          onChange={(v) => set({ q: v }, { replace: true })}
          className="w-full md:max-w-sm"
        />
        <FilterBar filters={filters} activeCount={activeCount} className="md:flex-1" />
      </div>
      <p className="text-sm text-ink-muted" aria-live="polite">
        {shown === total ? plural(total, 'item') : `${shown.toLocaleString()} of ${plural(total, 'item')}`}
      </p>
      {pools.length === 0 ? (
        <EmptyState
          title="No loot matches"
          description="Nothing in these pools matches the search and filters."
          action={<Button variant="secondary" onClick={clear}>Clear filters</Button>}
        />
      ) : (
        pools.map((pool) => (
          <section key={pool.key} className="space-y-2">
            <h3 className="text-lg font-semibold text-ink">
              {pool.title}
              {pool.detail && <span className="ml-2 text-base font-normal text-ink-muted">{pool.detail}</span>}
            </h3>
            <PoolRows pool={pool} />
          </section>
        ))
      )}
    </div>
  )
}
