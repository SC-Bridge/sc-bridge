import React from 'react'
import WeaponBlock from './WeaponBlock'
import LockedPort from './LockedPort'

// A turret in the loadout view (UX overhaul plan 17a): its name, then the
// weapons mounted on it. Locked guns (door guns, where the mount is the gun)
// show as locked slots.

const stockNameOf = (item) => item.child_name || item.component_name || 'the stock part'
const isLocked = (item) => item.editable === 0 || item.editable === false

function turretTitle(item) {
  const base = item.mount_name || (item.port_name || '').replace(/^hardpoint_/, '').replace(/_/g, ' ')
  const where = item.mount_name ? (item.port_name || '').replace(/^hardpoint_turret_/, '').replace(/^hardpoint_/, '').replace(/_/g, ' ') : ''
  return where ? `${base}, ${where}` : base
}

function Gun({ item, overrides, onOpenPicker, onAddToCart, onResetComponent, renderGadgets }) {
  const override = overrides[item.port_id]
  const effective = override ? { ...item, ...override } : item
  return (
    <li>
      <WeaponBlock
        item={effective}
        isCustomized={Boolean(override)}
        stockName={stockNameOf(item)}
        onClickWeapon={() => onOpenPicker(item.port_id, item.port_type)}
        onAddToCart={onAddToCart ? () => onAddToCart(effective) : undefined}
        onReset={override && onResetComponent ? () => onResetComponent(item.port_id) : undefined}
      />
      {renderGadgets?.(effective)}
    </li>
  )
}

export default function TurretHeader({ item, children = [], overrides = {}, onOpenPicker, onAddToCart, onResetComponent, renderGadgets }) {
  const guns = children.length > 0 ? children : [item]
  const shared = { overrides, onOpenPicker, onAddToCart, onResetComponent, renderGadgets }
  return (
    <div className="py-2">
      <h4 className="px-2 text-base font-semibold text-ink">
        {turretTitle(item) || 'Turret'}
        {item.weapon_count > 0 && <span className="font-normal text-ink-muted">, {item.weapon_count} {item.weapon_count === 1 ? 'weapon' : 'weapons'}</span>}
      </h4>
      <ul aria-label={`Mounted on ${turretTitle(item) || 'this turret'}`} className="ml-2 border-l border-line pl-3 sm:ml-6">
        {guns.map((gun) => {
          const locked = isLocked(gun) && (children.length === 0 || !gun.mount_name || gun.mount_name === gun.child_name)
          return locked
            ? <li key={gun.port_id}><LockedPort item={gun} /></li>
            : <Gun key={gun.port_id} item={gun} {...shared} />
        })}
      </ul>
    </div>
  )
}
