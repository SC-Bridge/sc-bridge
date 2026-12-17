import SlotRow from './SlotRow'
import { fmtDec1 } from './loadoutHelpers'

// A missile or torpedo rack in the loadout view (UX overhaul plan 17a): the
// rack, then how many of which missile it holds.

export default function MissileBlock({ item, onClick, onAddToCart }) {
  const rackName = item.mount_name || item.component_name || 'Missile rack'
  const missile = item.child_name && item.child_name !== rackName ? item.child_name : null
  // Some racks come without their missile named; then only the count is known.
  const count = item.missile_count > 0 ? item.missile_count : null
  const held = missile
    ? [count ? `${count} × ${missile}` : missile, item.component_size != null ? `size ${item.component_size}` : null].filter(Boolean).join(', ')
    : count && `Holds ${count} ${count === 1 ? 'missile' : 'missiles'}`
  return (
    <SlotRow
      item={item}
      size={item.size_max > 0 ? item.size_max : null}
      name={rackName}
      thumbTitle={missile || rackName}
      lines={[held, item.damage_per_shot ? `${fmtDec1(item.damage_per_shot)} damage each` : null]}
      onOpen={onClick}
      onAddToCart={onAddToCart}
    />
  )
}
