import { useState } from 'react'
import { useShipLoadout, useShipModules, useOwnedModules } from '../../hooks/useAPI'
import { visibleModules } from '../../lib/moduleVisibility'
import { renderUrl } from '../../lib/renders'
import ModulesSection from '../Loadout/ModulesSection'
import { COMPONENT_TYPES, WEAPON_TYPES, sizeOf, rowStats, detailStats, portFacts, groupLoadout } from './componentStats'
import Button from '../../ui/Button'
import LinkButton from '../../ui/LinkButton'
import Sheet from '../../ui/Sheet'
import Stage from '../../ui/Stage'
import FactList from '../../ui/FactList'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { focusRing } from '../../ui/focusRing'

// Components and Weapons tabs of the ship detail page (UX overhaul plan 16b):
// the ship's ports by category, each fitted part opening a sheet of its facts.

const rowButton = `flex w-full min-h-11 items-start gap-4 rounded-lg px-3 py-3 text-left transition-colors hover:bg-surface-raised ${focusRing}`

function SizeBox({ size }) {
  return (
    <span className="flex h-11 w-16 shrink-0 items-center justify-center rounded-lg border border-line text-sm text-ink">
      {size != null ? `Size ${size}` : 'No size'}
    </span>
  )
}

function PartRow({ item, onOpen }) {
  const meta = [item.grade && `Grade ${item.grade}`, item.component_class].filter(Boolean).join(', ')
  const stats = rowStats(item)
  return (
    <button type="button" onClick={() => onOpen(item)} className={rowButton}>
      <SizeBox size={sizeOf(item)} />
      <span className="min-w-0 flex-1">
        <span className="block text-base text-ink">{item.component_name}</span>
        {item.manufacturer_name && <span className="block text-sm text-ink-muted sm:hidden">{item.manufacturer_name}</span>}
        {meta && <span className="block text-sm text-ink-muted">{meta}</span>}
        {stats.length > 0 && (
          <span className="block text-sm text-ink-muted">{stats.map((s) => `${s.label} ${s.value}`).join(', ')}</span>
        )}
      </span>
      {item.manufacturer_name && <span className="hidden max-w-[12rem] shrink-0 text-right text-sm text-ink-muted sm:block">{item.manufacturer_name}</span>}
    </button>
  )
}

function EmptyPort({ item }) {
  return (
    <div className="flex items-center gap-4 px-3 py-3">
      <SizeBox size={sizeOf(item)} />
      <span className="text-base text-ink-muted">Empty</span>
    </div>
  )
}

function Group({ category, rows, onOpen }) {
  const [showEmpty, setShowEmpty] = useState(false)
  const filled = rows.filter((r) => r.component_name)
  const emptyMounts = rows.flatMap((r) => r.mounted).filter((m) => !m.component_name).length
  const empties = rows.length - filled.length + emptyMounts
  const shown = showEmpty ? rows : filled
  const showMount = (m) => showEmpty || Boolean(m.component_name)
  const count = rows.length > filled.length ? `${filled.length} of ${rows.length} fitted` : `${rows.length} fitted`
  const ports = empties === 1 ? 'port' : 'ports'
  return (
    <section aria-label={category} className="rounded-xl border border-line bg-surface-card p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2">
        <div className="flex items-baseline gap-3">
          <h3 className="text-lg font-semibold text-ink">{category}</h3>
          <span className="text-sm text-ink-muted">{count}</span>
        </div>
        {empties > 0 && (
          <Button variant="quiet" onClick={() => setShowEmpty((v) => !v)}>
            {showEmpty ? `Hide ${empties} empty ${ports}` : `Show ${empties} empty ${ports}`}
          </Button>
        )}
      </div>
      {shown.length > 0 && (
        <ul className="divide-y divide-line">
          {shown.map((item) => (
            <li key={item.port_id}>
              {item.component_name ? <PartRow item={item} onOpen={onOpen} /> : <EmptyPort item={item} />}
              {item.mounted.some(showMount) && (
                <ul aria-label={`Mounted on ${item.component_name || 'this turret'}`} className="ml-8 border-l border-line pl-3">
                  {item.mounted.filter(showMount).map((w) => (
                    <li key={w.port_id}>
                      {w.component_name ? <PartRow item={w} onOpen={onOpen} /> : <EmptyPort item={w} />}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function PartSheet({ item, onClose }) {
  const description = [item?.manufacturer_name, item?.category_label].filter(Boolean).join(', ')
  return (
    <Sheet
      title={item?.component_name || ''}
      description={description || undefined}
      open={Boolean(item)}
      onOpenChange={(open) => { if (!open) onClose() }}
    >
      {item && (
        <div className="space-y-6">
          {item.render && <Stage src={renderUrl(item.render, 512)} name={item.component_name} fit="width" className="aspect-[4/3] w-full" />}
          <p className="text-base text-ink-muted">
            {[sizeOf(item) != null && `Size ${sizeOf(item)}`, item.grade && `Grade ${item.grade}`, item.component_class].filter(Boolean).join(', ')}
          </p>
          {detailStats(item).length > 0
            ? <FactList title="Stats" items={detailStats(item)} />
            : <p className="text-base text-ink-muted">No detailed stats for this part yet.</p>}
          <FactList title="Port" items={portFacts(item)} />
        </div>
      )}
    </Sheet>
  )
}

function Loadout({ items, onOpen }) {
  return (
    <div className="space-y-4">
      {groupLoadout(items).map((g) => <Group key={g.category} category={g.category} rows={g.rows} onOpen={onOpen} />)}
    </div>
  )
}

function useTabLoadout(slug, types) {
  const { data, loading, error, refetch } = useShipLoadout(slug)
  const items = (data || []).filter((r) => types.has(r.port_type))
  return { items, loading, error, refetch }
}

const failed = (refetch) => (
  <ErrorState title="Couldn't load this ship's loadout" description="Check your connection, then try again." onRetry={refetch} />
)

export function ComponentsTab({ slug }) {
  const { items, loading, error, refetch } = useTabLoadout(slug, COMPONENT_TYPES)
  const { data: modules } = useShipModules(slug)
  const { data: ownedModules } = useOwnedModules(slug)
  const [selected, setSelected] = useState(null)
  if (loading) return <LoadingState shape="list" label="Loading components" />
  if (error) return failed(refetch)
  const hasModules = visibleModules(modules).length > 0
  if (items.length === 0 && !hasModules) {
    return <EmptyState title="No component data yet" description="The game data lists no power plants, coolers, shields or drives for this ship." />
  }
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <LinkButton to={`/loadout/${encodeURIComponent(slug)}`}>Customise loadout</LinkButton>
      </div>
      <Loadout items={items} onOpen={setSelected} />
      {hasModules && <ModulesSection modules={modules} ownedTitles={ownedModules} />}
      <PartSheet item={selected} onClose={() => setSelected(null)} />
    </div>
  )
}

export function WeaponsTab({ slug }) {
  const { items, loading, error, refetch } = useTabLoadout(slug, WEAPON_TYPES)
  const [selected, setSelected] = useState(null)
  if (loading) return <LoadingState shape="list" label="Loading weapons" />
  if (error) return failed(refetch)
  if (items.length === 0) {
    return <EmptyState title="No weapon hardpoints" description="The game data lists no guns, turrets or missiles for this ship." />
  }
  return (
    <>
      <Loadout items={items} onOpen={setSelected} />
      <PartSheet item={selected} onClose={() => setSelected(null)} />
    </>
  )
}
