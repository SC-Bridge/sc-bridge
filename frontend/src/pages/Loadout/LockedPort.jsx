import { Lock } from 'lucide-react'
import { SizeBox } from './SlotRow'
import { SlotThumb } from './loadoutHelpers'
import { sizeOf } from '../ShipDetail/componentStats'

// A slot the player cannot change, in the loadout view (UX overhaul plan
// 17a). Locked is not the same as a fixed (non-gimballed) mount: door guns
// are locked but gimballed.

function humanizePortName(portName) {
  if (!portName) return 'Locked slot'
  return portName
    .replace(/^hardpoint_/, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

export default function LockedPort({ item }) {
  const name = item.child_name || item.component_name || item.mount_name || humanizePortName(item.port_name)
  const size = sizeOf(item)
  return (
    <div className="flex items-start gap-3 py-2">
      <div className="mt-1 hidden sm:block">
        <SlotThumb item={item} title={name} aspectRatio="row" />
      </div>
      <div className="flex min-h-11 min-w-0 flex-1 items-start gap-4 px-2 py-1">
        <SizeBox size={size} />
        <span className="min-w-0 flex-1">
          <span className="block text-base text-ink">{name}</span>
          {item.manufacturer_name && <span className="block text-sm text-ink-muted">{item.manufacturer_name}</span>}
        </span>
      </div>
      <span className="flex min-h-11 shrink-0 items-center gap-2 px-2 text-sm text-ink-muted" title="This part can't be changed">
        <Lock aria-hidden="true" className="h-4 w-4" />
        <span>Locked</span>
      </span>
    </div>
  )
}
