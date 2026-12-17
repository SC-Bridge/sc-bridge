import { useId } from 'react'
import Button from '../../ui/Button'
import SlotRow, { EmptySlot } from './SlotRow'
import WeaponBlock from './WeaponBlock'
import MissileBlock from './MissileBlock'
import TurretHeader from './TurretHeader'
import LockedPort from './LockedPort'
import { isMissileRack } from './slotGroups'
import { rowStats, sizeOf } from '../ShipDetail/componentStats'

// One group of slots in the loadout view (UX overhaul plan 17a): a card with
// the group's name, how many slots it has and how many the player changed,
// and a row for every slot.

const isTurretHousing = (item) => !item.parent_port_id && (item.port_type === 'turret' || (item.port_type === 'weapon' && item.weapon_count > 1))
const isLocked = (item) => item.editable === 0 || item.editable === false
const isEmpty = (item) => !item.component_name && !item.child_name && !item.mount_name
const stockNameOf = (item) => item.child_name || item.component_name || 'the stock part'

function systemFacts(item) {
  const stats = rowStats(item).map((s) => `${s.label} ${s.value}`).join(', ')
  return [[item.grade && `Grade ${item.grade}`, item.manufacturer_name].filter(Boolean).join(', '), stats]
}

function SystemSlot({ item, overrides, onOpenPicker, onAddToCart, onResetComponent }) {
  const override = overrides[item.port_id]
  const effective = override ? { ...item, ...override } : item
  const name = effective.component_name || effective.child_name || 'Unnamed part'
  return (
    <SlotRow
      item={effective}
      size={sizeOf(effective)}
      name={name}
      lines={systemFacts(effective)}
      changed={Boolean(override)}
      stockName={stockNameOf(item)}
      onOpen={() => onOpenPicker(item.port_id, item.port_type)}
      onReset={override ? () => onResetComponent(item.port_id) : undefined}
      onAddToCart={onAddToCart ? () => onAddToCart(effective) : undefined}
    />
  )
}

function Slot({ item, group, isWeaponSection, ...actions }) {
  const { overrides, onOpenPicker, onAddToCart, onResetComponent, renderGadgets } = actions

  if (isMissileRack(item)) {
    return <MissileBlock item={item} onClick={() => onOpenPicker(item.port_id, 'missile')} onAddToCart={onAddToCart ? () => onAddToCart(item) : undefined} />
  }
  if (isTurretHousing(item)) {
    const children = group.items.filter((c) => c.parent_port_id === item.port_id)
    return <TurretHeader item={item} children={children} {...actions} />
  }
  if (isWeaponSection || item.port_type === 'weapon') {
    const override = overrides[item.port_id]
    const effective = override ? { ...item, ...override } : item
    return (
      <>
        <WeaponBlock
          item={effective}
          isCustomized={Boolean(override)}
          stockName={stockNameOf(item)}
          onClickWeapon={() => onOpenPicker(item.port_id, item.port_type)}
          onAddToCart={onAddToCart ? () => onAddToCart(effective) : undefined}
          onReset={override ? () => onResetComponent(item.port_id) : undefined}
        />
        {renderGadgets?.(effective)}
      </>
    )
  }
  if (isLocked(item)) return <LockedPort item={item} />
  if (isEmpty(item)) return <EmptySlot size={sizeOf(item)} />

  const jumpDrive = item.port_type === 'quantum_drive'
    ? group.items.find((c) => c.port_type === 'jump_drive' && c.parent_port_id === item.port_id)
    : null
  return (
    <>
      <SystemSlot item={item} {...actions} />
      {jumpDrive && (
        <ul aria-label={`Fitted with ${item.component_name || 'this drive'}`} className="ml-2 border-l border-line pl-3 sm:ml-6">
          <li><SystemSlot item={jumpDrive} {...actions} /></li>
        </ul>
      )}
    </>
  )
}

// Rows a group lists itself: turret guns sit under their turret and jump
// drives under their quantum drive.
function topLevel(group) {
  const turretIds = new Set(group.items.filter(isTurretHousing).map((i) => i.port_id))
  const driveIds = new Set(group.items.filter((i) => i.port_type === 'quantum_drive').map((i) => i.port_id))
  return group.items.filter((i) => !turretIds.has(i.parent_port_id) && !(i.port_type === 'jump_drive' && driveIds.has(i.parent_port_id)))
}

export default function SlotGroup({ group, collapsed, onToggle, overrides, onResetCategory, onResetComponent, onOpenPicker, onAddToCart, renderGadgets, isWeaponSection = false }) {
  const listId = useId()
  const changed = group.items.filter((i) => overrides[i.port_id]).length
  const slots = group.items.length
  const actions = { overrides, onOpenPicker, onAddToCart, onResetComponent, renderGadgets }

  return (
    <section aria-label={group.label} className="rounded-xl border border-line bg-surface-card p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-2">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h3 className="text-lg font-semibold text-ink">{group.label}</h3>
          <span className="text-sm text-ink-muted">{slots === 1 ? '1 slot' : `${slots} slots`}</span>
          {changed > 0 && <span className="text-sm text-ink-muted">{changed} changed</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {changed > 0 && (
            <Button variant="quiet" onClick={() => onResetCategory(group.items.map((i) => i.port_id))}>Put back all</Button>
          )}
          <Button variant="quiet" aria-expanded={!collapsed} aria-controls={collapsed ? undefined : listId} onClick={onToggle}>
            {collapsed ? 'Show' : 'Hide'}
          </Button>
        </div>
      </div>
      {!collapsed && (
        <ul id={listId} className="divide-y divide-line">
          {topLevel(group).map((item) => (
            <li key={item.port_id}>
              <Slot item={item} group={group} isWeaponSection={isWeaponSection} {...actions} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
