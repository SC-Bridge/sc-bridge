import { useState, useMemo } from 'react'
import { ShoppingCart, Check, ArrowDown, ArrowUp } from 'lucide-react'
import { useCompatibleComponents } from '../../hooks/useAPI'
import Dialog from '../../ui/Dialog'
import SearchField from '../../ui/SearchField'
import Select from '../../ui/Select'
import Checkbox from '../../ui/Checkbox'
import Button from '../../ui/Button'
import IconButton from '../../ui/IconButton'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import { focusRing } from '../../ui/focusRing'
import { SlotThumb } from './loadoutHelpers'
import { pickerColumns, resolvedType, defaultSort, sortOptions, filterParts, sortParts, availability, cells } from './pickerColumns'

const NOUN = {
  weapon: 'a weapon', turret: 'a turret', missile: 'a missile', countermeasure: 'a countermeasure',
  mining_laser: 'a mining laser', salvage_head: 'a salvage head', salvage_module: 'a salvage module',
  shield: 'a shield generator', cooler: 'a cooler', power: 'a power plant', quantum_drive: 'a quantum drive',
  jump_drive: 'a jump drive', sensor: 'a radar', qed: 'a QED',
}

const ALL = ''

function sizeRange(data) {
  const { min_size: lo, max_size: hi } = data
  if (lo == null && hi == null) return null
  if (lo == null || lo === hi) return `Size ${hi}`
  if (hi == null) return `Size ${lo}`
  return `Size ${lo}–${hi}`
}

function PartRow({ part, columns, equipped, onChoose, onAddToCart }) {
  const isDefault = !!part.is_stock
  const facts = [part.manufacturer_name, part.size != null ? `Size ${part.size}` : null, part.grade != null ? `Grade ${part.grade}` : null].filter(Boolean)
  return (
    <li
      aria-label={part.name}
      className={`relative grid gap-x-4 gap-y-2 border-b border-line px-3 py-3 md:items-center md:[grid-template-columns:var(--picker-cols)] ${equipped ? 'bg-surface-raised' : 'hover:bg-surface-raised'}`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="relative z-10 hidden shrink-0 sm:block">
          <SlotThumb item={part} title={part.name} aspectRatio="row" />
        </div>
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => onChoose(part)}
            aria-label={`Choose ${part.name}`}
            className={`block text-left text-base font-semibold after:absolute after:inset-0 ${equipped ? 'text-accent' : 'text-ink'} ${focusRing}`}
          >
            {part.name}
          </button>
          {facts.length > 0 && <p className="text-sm text-ink-muted">{facts.join(', ')}</p>}
          {(equipped || isDefault) && (
            <p className="flex flex-wrap items-center gap-x-3 text-sm">
              {equipped && <span className="flex items-center gap-1 font-semibold text-accent"><Check aria-hidden="true" className="h-4 w-4" /> Equipped</span>}
              {isDefault && <span className="text-ink-muted">Default</span>}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm md:contents">
        {cells(part, columns).map((c) => (
          c.value === null
            ? <span key={c.key} className="hidden text-ink-muted md:block md:text-right" aria-label={`${c.label}: none`}>–</span>
            : (
              <span key={c.key} className="text-ink md:text-right">
                <span className="text-ink-muted md:sr-only">{c.label} </span>{c.value}
              </span>
            )
        ))}
        <span className="text-ink md:text-right">{availability(part)}</span>
      </div>
      <div className="absolute right-2 top-2 z-10 md:static">
        <IconButton label={`Add ${part.name} to cart`} icon={ShoppingCart} onClick={() => onAddToCart(part)} />
      </div>
    </li>
  )
}

/**
 * Picker for one slot: every part that fits, with the key numbers for that
 * kind of part. A wide dialog from md up; rises from the bottom on phones.
 */
export default function ComponentPicker({ slug, portId, portType, currentOverride, onSelect, onAddToCart, onClose }) {
  const { data, loading, error, refetch } = useCompatibleComponents(slug, portId)
  const [text, setText] = useState('')
  const [maker, setMaker] = useState(ALL)
  const [damage, setDamage] = useState(ALL)
  const [showSmaller, setShowSmaller] = useState(false)
  const [sortChoice, setSortChoice] = useState(null)
  const [cartNote, setCartNote] = useState(null)
  const [cartFailed, setCartFailed] = useState(null)

  const parts = useMemo(() => data?.components || [], [data])
  const type = resolvedType(parts, portType)
  const columns = pickerColumns(type)
  const sort = sortChoice || defaultSort(type)
  const [sortKey, sortDir] = sort.split(':')
  const maxSize = data?.max_size || 0
  const equippedUuid = currentOverride?.component_uuid || null

  const makers = useMemo(() => [...new Set(parts.map((p) => p.manufacturer_name).filter(Boolean))].sort(), [parts])
  const damageTypes = useMemo(() => [...new Set(parts.map((p) => p.damage_type).filter(Boolean))].sort(), [parts])
  const canShowSmaller = maxSize > 0 && data?.min_size != null && data.min_size < maxSize

  const shown = useMemo(
    () => sortParts(filterParts(parts, { text, maker, damage, showSmaller, maxSize }), sortKey, sortDir),
    [parts, text, maker, damage, showSmaller, maxSize, sortKey, sortDir],
  )

  function sortBy(key) {
    if (key === sortKey) setSortChoice(`${key}:${sortDir === 'desc' ? 'asc' : 'desc'}`)
    else setSortChoice(`${key}:${key === 'name' ? 'asc' : 'desc'}`)
  }

  function clearFilters() {
    setText('')
    setMaker(ALL)
    setDamage(ALL)
    setShowSmaller(false)
  }

  async function addToCart(part) {
    setCartNote(null)
    setCartFailed(null)
    try {
      await onAddToCart(part)
      setCartNote(`Added ${part.name} to the cart.`)
    } catch (e) {
      console.error('[loadout] add to cart failed', e)
      setCartFailed(part.name)
    }
  }

  const title = `Choose ${NOUN[type] || NOUN[portType] || 'a part'}`
  const description = data && parts.length > 0
    ? [sizeRange(data), `${parts.length} part${parts.length === 1 ? '' : 's'} fit`].filter(Boolean).join(', ')
    : undefined

  let body
  if (loading && !data) {
    body = <LoadingState label="Loading parts" />
  } else if (error) {
    if (typeof error === 'string' || error instanceof Error) console.error('[loadout] compatible parts failed', error)
    body = <ErrorState title="Couldn't load the parts for this slot" description="Try again in a moment." onRetry={refetch} />
  } else if (parts.length === 0) {
    body = <EmptyState title="No parts fit this slot" description="The game files list nothing else for this slot." />
  } else {
    const SortIcon = sortDir === 'desc' ? ArrowDown : ArrowUp
    body = (
      <div className="space-y-4" style={{ '--picker-cols': `minmax(14rem,2fr) repeat(${columns.length + 1}, minmax(5rem,1fr)) 2.75rem` }}>
        <div className="flex flex-wrap items-end gap-3">
          <SearchField label="Filter by name or maker" value={text} onChange={setText} className="w-full sm:w-72" />
          <Select label="Sort by" value={sort} onChange={setSortChoice} options={sortOptions(columns)} />
          {makers.length > 1 && (
            <Select label="Maker" value={maker} onChange={setMaker} options={[{ value: ALL, label: 'All makers' }, ...makers.map((m) => ({ value: m, label: m }))]} />
          )}
          {damageTypes.length > 1 && (
            <Select label="Damage type" value={damage} onChange={setDamage} options={[{ value: ALL, label: 'All damage types' }, ...damageTypes.map((d) => ({ value: d, label: d }))]} />
          )}
          {canShowSmaller && <Checkbox label="Show smaller sizes" checked={showSmaller} onChange={setShowSmaller} />}
        </div>

        <p className="text-sm text-ink-muted">{shown.length} of {parts.length} shown</p>
        {cartNote && <p role="status" className="text-sm text-ink">{cartNote}</p>}
        {cartFailed && <p role="alert" className="text-sm text-ink">Couldn't add {cartFailed} to the cart. Try again.</p>}

        {shown.length === 0 ? (
          <EmptyState
            title="Nothing matches these filters"
            description="Clear the filters to see every part that fits."
            action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
          />
        ) : (
          <div>
            <div className="hidden gap-x-4 border-b border-line px-3 pb-2 text-sm text-ink-muted md:grid md:[grid-template-columns:var(--picker-cols)]">
              <button type="button" onClick={() => sortBy('name')} aria-label="Sort by name" className={`flex items-center gap-1 text-left ${focusRing}`}>
                Part {sortKey === 'name' && <SortIcon aria-hidden="true" className="h-4 w-4" />}
              </button>
              {columns.map((c) => (
                <button key={c.key} type="button" onClick={() => sortBy(c.key)} aria-label={`Sort by ${c.label}`} className={`flex items-center justify-end gap-1 text-right ${sortKey === c.key ? 'text-ink' : ''} ${focusRing}`}>
                  {c.label} {sortKey === c.key && <SortIcon aria-hidden="true" className="h-4 w-4" />}
                </button>
              ))}
              <span className="text-right">Where to get</span>
              <span className="sr-only">Cart</span>
            </div>
            <ul>
              {shown.map((part) => (
                <PartRow
                  key={part.id ?? part.uuid}
                  part={part}
                  columns={columns}
                  equipped={equippedUuid ? part.uuid === equippedUuid : !!part.is_stock}
                  onChoose={onSelect}
                  onAddToCart={addToCart}
                />
              ))}
            </ul>
          </div>
        )}
      </div>
    )
  }

  return (
    <Dialog title={title} description={description} open onOpenChange={(open) => { if (!open) onClose() }} wide sheetOnPhone>
      {body}
    </Dialog>
  )
}
