// The item picker for the chosen slot (UX overhaul plan 27). It works like
// the ship part picker: everything that fits the slot, the key numbers for
// that kind of item, sort and filters, and Choose on every row. Rows can also
// be dragged onto a slot or the bench. On phones LoadoutContainer opens this
// in a Sheet with dragging off, so the list scrolls under a finger.
import { useMemo, useState } from 'react'
import { useDraggable } from '@dnd-kit/core'
import { Check } from 'lucide-react'
import ItemImage from '../../components/ItemImage'
import SearchField from '../../ui/SearchField'
import Select from '../../ui/Select'
import Checkbox from '../../ui/Checkbox'
import Button from '../../ui/Button'
import EmptyState from '../../ui/EmptyState'
import { focusRing } from '../../ui/focusRing'
import { sortOptions } from '../Loadout/pickerColumns'
import { labelForSlotKey } from './MyLoadout'
import {
  entriesForSlot, attachmentEntries, columnsFor, nounForSlot, defaultSort, filterEntries, sortEntries,
} from './pickerItems'

const ALL = ''
const values = (entries, read) => [...new Set(entries.map(read).filter(Boolean))].sort()
const choices = (allLabel, list) => [{ value: ALL, label: allLabel }, ...list.map((v) => ({ value: v, label: v }))]

function ownStatus(ownership, uuid) {
  if (!uuid) return null
  if (ownership?.owned?.has(uuid)) return 'Owned'
  if (ownership?.wishlisted?.has(uuid)) return 'On your wishlist'
  return null
}

function PickerRow({ entry, equipped, status, onChoose, draggable }) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({
    id: `${draggable ? 'pick' : 'sheet'}-${entry.key}`,
    data: entry.payload,
    disabled: !draggable,
  })
  const facts = [entry.maker, ...entry.facts].filter(Boolean)
  return (
    <li
      ref={setNodeRef}
      {...(draggable ? listeners : {})}
      {...(draggable ? attributes : {})}
      role="listitem"
      aria-label={entry.name}
      data-testid={`pick-${entry.key}`}
      className={`relative flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-2 py-3 ${draggable ? 'touch-none' : ''} ${equipped ? 'bg-surface-raised' : 'hover:bg-surface-raised'} ${isDragging ? 'opacity-40' : ''}`}
    >
      {entry.render && (
        <span className="block w-16 shrink-0">
          <ItemImage render={entry.render} alt="" aspectRatio="thumbnail" className="!bg-transparent" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onChoose(entry)}
          aria-label={`Choose ${entry.name}`}
          className={`block text-left text-base font-semibold after:absolute after:inset-0 ${equipped ? 'text-accent' : 'text-ink'} ${focusRing}`}
        >
          {entry.name}
        </button>
        {facts.length > 0 && <p className="text-sm text-ink-muted">{facts.join(', ')}</p>}
        {(equipped || status) && (
          <p className="flex flex-wrap items-center gap-x-3 text-sm">
            {equipped && <span className="flex items-center gap-1 font-semibold text-accent"><Check aria-hidden="true" className="h-4 w-4" /> Equipped</span>}
            {status && <span className={status === 'Owned' ? 'text-accent' : 'text-ink'}>{status}</span>}
          </p>
        )}
      </div>
      {entry.numbers.length > 0 && (
        <dl className="flex w-full flex-wrap gap-x-4 gap-y-1 text-sm">
          {entry.numbers.map((n) => (
            <div key={n.key} className="flex gap-1">
              <dt className="text-ink-muted">{n.label}{' '}</dt>
              <dd className="font-semibold text-ink">{n.text}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  )
}

function PickerList({ label, note, entries, equippedKey, ownership, onChoose, draggable }) {
  const id = `picker-${label.replace(/[^a-z]+/gi, '-').toLowerCase()}`
  return (
    <section className="space-y-1">
      <h4 id={id} className="text-sm font-semibold text-ink-muted">{label}</h4>
      {note && <p className="text-sm text-ink-muted">{note}</p>}
      <ul aria-labelledby={id}>
        {entries.map((e) => (
          <PickerRow key={e.key} entry={e} equipped={equippedKey(e)} status={ownStatus(ownership, e.uuid)}
            onChoose={onChoose} draggable={draggable} />
        ))}
      </ul>
    </section>
  )
}

export default function ItemSource({
  slotKey, weapon = null, weapons = [], attachments = [], builds = [], armours = [], armourBuilds = [],
  utility = [], knives = [], magazines = [], ownership = {}, equipped = null, loadoutWeaponClasses = null,
  onChoose, draggable = true, showHeading = true,
}) {
  const [text, setText] = useState('')
  // Sort and filters belong to one kind of item; a weapon sort means nothing
  // on armour. Each is kept with the kind it was set for.
  const [sortChoice, setSortChoice] = useState({ kind: null, value: null })
  const [filters, setFilters] = useState({ kind: null, maker: ALL, damageType: ALL, weight: ALL })
  const [allMagazines, setAllMagazines] = useState(false)

  const { kind, designs, items } = useMemo(
    () => entriesForSlot(slotKey, { weapons, armours, builds, armourBuilds, utility, knives, magazines }),
    [slotKey, weapons, armours, builds, armourBuilds, utility, knives, magazines],
  )
  const attachmentList = useMemo(
    () => (kind === 'weapon' ? attachmentEntries(weapon, attachments) : []),
    [kind, weapon, attachments],
  )

  const slotLabel = labelForSlotKey(slotKey)
  const sort = (sortChoice.kind === kind && sortChoice.value) || defaultSort(kind)
  const [sortKey, sortDir] = sort.split(':')
  const active = filters.kind === kind ? filters : { maker: ALL, damageType: ALL, weight: ALL }
  const setFilter = (name) => (value) => setFilters({ ...active, kind, [name]: value })

  const all = useMemo(() => [...designs, ...items], [designs, items])
  const makers = useMemo(() => values(items, (e) => e.maker), [items])
  const damageTypes = useMemo(() => values(items, (e) => e.damageType), [items])
  const weights = useMemo(() => values(items, (e) => e.weight), [items])
  const canKeepToWeapons = kind === 'magazine' && loadoutWeaponClasses?.size > 0
  const fitsClasses = canKeepToWeapons && !allMagazines ? loadoutWeaponClasses : null

  const criteria = { text, ...active, fitsClasses }
  const shownDesigns = sortEntries(filterEntries(designs, criteria), sortKey, sortDir)
  const shownItems = sortEntries(filterEntries(items, criteria), sortKey, sortDir)
  const shownAttachments = sortEntries(filterEntries(attachmentList, { text }), 'name', 'asc')
  const shownCount = shownDesigns.length + shownItems.length

  const equippedKey = (e) => Boolean(equipped?.itemUuid) && e.itemUuid === equipped.itemUuid
    && (e.design ? equipped.buildId != null && e.buildId === equipped.buildId : !equipped.buildId)

  function clearFilters() {
    setText('')
    setFilters({ kind, maker: ALL, damageType: ALL, weight: ALL })
    setAllMagazines(true)
  }

  const listProps = { equippedKey, ownership, onChoose, draggable }

  if (!kind || all.length === 0) {
    return (
      <EmptyState
        title={`Nothing fits ${slotLabel}`}
        description={kind ? 'The game data lists nothing for this slot yet.' : 'This slot takes no items.'}
      />
    )
  }

  return (
    <div className="space-y-4">
      <div>
        {showHeading && <h3 className="text-lg font-semibold text-ink">Choose {nounForSlot(slotKey)} for {slotLabel}</h3>}
        <p className="text-sm text-ink-muted">{all.length} fit</p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <SearchField label="Filter by name or maker" value={text} onChange={setText} className="w-full" data-testid="item-source-search" />
        {columnsFor(kind).length > 0 && (
          <Select label="Sort by" value={sort} onChange={(value) => setSortChoice({ kind, value })} options={sortOptions(columnsFor(kind))} />
        )}
        {makers.length > 1 && <Select label="Maker" value={active.maker} onChange={setFilter('maker')} options={choices('All makers', makers)} />}
        {damageTypes.length > 1 && <Select label="Damage type" value={active.damageType} onChange={setFilter('damageType')} options={choices('All damage types', damageTypes)} />}
        {weights.length > 1 && <Select label="Weight" value={active.weight} onChange={setFilter('weight')} options={choices('Any weight', weights)} />}
        {canKeepToWeapons && <Checkbox label="Only magazines for your weapons" checked={!allMagazines} onChange={(on) => setAllMagazines(!on)} />}
      </div>

      <p className="text-sm text-ink-muted">{shownCount} of {all.length} shown</p>

      {shownCount === 0 ? (
        <EmptyState
          title="Nothing matches these filters"
          description={`Clear the filters to see everything that fits ${slotLabel}.`}
          action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
        />
      ) : (
        <>
          {shownDesigns.length > 0 && <PickerList label="Your designs" entries={shownDesigns} {...listProps} />}
          {shownItems.length > 0 && <PickerList label="Everything that fits" entries={shownItems} {...listProps} />}
        </>
      )}

      {shownAttachments.length > 0 && (
        <PickerList
          label={`Attachments for the ${weapon?.base_stats?.item_name || weapon?.name}`}
          note="Choosing one fits it on the bench."
          entries={shownAttachments}
          {...listProps}
        />
      )}
    </div>
  )
}
