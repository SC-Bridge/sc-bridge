import React from 'react'
import { Box } from 'lucide-react'

/**
 * Ship page storage tile: the ship's personal inventory capacity.
 * `scu` is vehicles.vehicle_inventory, which the pipeline already stores in SCU.
 */
export default function PersonalInventoryTile({ scu }) {
  if (scu == null || !(scu > 0)) return null
  return (
    <div className="flex items-center gap-3">
      <div className="rounded-lg bg-surface-raised p-2.5 text-ink-muted">
        <Box aria-hidden="true" className="h-5 w-5" />
      </div>
      <div>
        <p className="font-wide text-xl font-semibold text-ink">
          <span data-testid="personal-inventory">{scu.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>{' '}
          <span className="text-base font-normal text-ink-muted">SCU</span>
        </p>
        <p className="text-sm text-ink-muted">Personal inventory</p>
      </div>
    </div>
  )
}
