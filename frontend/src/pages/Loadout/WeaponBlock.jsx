import SlotRow from './SlotRow'
import { DMG_TYPES, getDamageType, fmtDec1 } from './loadoutHelpers'
import { sizeOf } from '../ShipDetail/componentStats'

// A weapon hardpoint in the loadout view (UX overhaul plan 17a): the gun, the
// gimbal or mount it sits on, and its damage. A click anywhere on the slot
// opens the parts that fit it.

export function weaponFacts(item) {
  const type = getDamageType(item)
  const damage = [
    type && DMG_TYPES[type].label,
    item.dps ? `${fmtDec1(item.dps)} DPS` : null,
    item.damage_per_shot ? `${fmtDec1(item.damage_per_shot)} alpha` : null,
  ].filter(Boolean).join(', ')
  return [
    [item.grade && `Grade ${item.grade}`, item.manufacturer_name].filter(Boolean).join(', '),
    damage,
  ]
}

export default function WeaponBlock({ item, isCustomized = false, stockName, onClickMount, onClickWeapon, onAddToCart, onReset }) {
  const fitted = item.child_name || item.component_name
  const weaponName = fitted || 'Empty'
  const count = item.weapon_count > 1 ? `${item.weapon_count} × ` : ''
  const hasMount = item.mount_name && item.mount_name !== weaponName
  return (
    <SlotRow
      item={item}
      size={sizeOf(item)}
      name={`${count}${weaponName}`}
      lines={[hasMount ? `On ${item.mount_name}` : null, ...weaponFacts(item)]}
      changed={isCustomized}
      stockName={stockName}
      onOpen={onClickWeapon || onClickMount}
      onReset={onReset}
      onAddToCart={fitted ? onAddToCart : undefined}
    />
  )
}
