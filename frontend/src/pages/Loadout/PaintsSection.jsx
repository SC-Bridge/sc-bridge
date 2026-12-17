import { useState } from 'react'
import { Palette, Check } from 'lucide-react'
import { useShipPaints, useOwnedPaints, equipFleetPaint } from '../../hooks/useAPI'
import ItemImage from '../../components/ItemImage'
import { focusRing } from '../../ui/focusRing'
import { paintThumb, pickerPaints, isEquipped, equipTarget } from '../../lib/paints'

/**
 * PaintsSection — paint selector for a fleet entry on /loadout.
 *
 * Shows the hull's default paint (its Standard livery, or a special edition's
 * own livery) first, then the paints the user OWNS on the ship's account that
 * fit the ship (paint_vehicles). Choosing a paint equips it via
 * PATCH /api/vehicles/:id/paint. The default is stored as NULL, so choosing it
 * (or the equipped paint again) goes back to it; there is no separate Unequip.
 *
 * Props: shipSlug, fleetId, equippedPaintId, rsiAccountId (only paints on that
 * account are offered), shipImage (a Standard livery has no image of its own),
 * onEquipped() to re-fetch the fleet entry after a change.
 *
 * Renders nothing when there is no paint to offer.
 */
export default function PaintsSection({ shipSlug, fleetId, equippedPaintId, rsiAccountId, shipImage, onEquipped }) {
  const { data: shipPaints, loading: paintsLoading } = useShipPaints(shipSlug)
  const { ownedSet, ownedPaints: ownedRows, loading: ownedLoading } = useOwnedPaints()
  const [busyPaintId, setBusyPaintId] = useState(null)
  const [failed, setFailed] = useState(false)

  if (paintsLoading || ownedLoading) return null
  if (!shipPaints?.length) return null

  // The server only lets a ship equip paints held on its own RSI account.
  // The hull's default needs no ownership row, so pickerPaints offers it regardless.
  const accountPaintIds = rsiAccountId != null
    ? new Set(ownedRows.filter((r) => r.rsi_account_id === rsiAccountId).map((r) => r.paint_id))
    : ownedSet
  const paints = pickerPaints(shipPaints, accountPaintIds)
  if (paints.length === 0) return null

  async function handleEquip(paint) {
    if (busyPaintId) return
    const target = equipTarget(paint, equippedPaintId)
    if (target === equippedPaintId) return
    setFailed(false)
    setBusyPaintId(paint.id)
    try {
      await equipFleetPaint(fleetId, target)
      await onEquipped?.()
    } catch (e) {
      console.error('[loadout] paint change failed', e)
      setFailed(true)
    } finally {
      setBusyPaintId(null)
    }
  }

  return (
    <section aria-label="Paints" className="space-y-4">
      <h2 className="font-wide text-xl font-semibold text-ink">
        Paints <span className="text-base font-normal text-ink-muted">({paints.length})</span>
      </h2>
      <p className="max-w-prose text-sm text-ink-muted">
        Paints you own on this ship's account. Choose the equipped paint again to go back to the default.
      </p>

      {failed && (
        <p role="alert" className="text-sm text-ink">Couldn't change the paint. Try again.</p>
      )}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {paints.map((paint) => {
          const equipped = isEquipped(paint, equippedPaintId)
          const thumb = paintThumb(paint, shipImage)
          return (
            <li key={paint.id}>
              <button
                type="button"
                onClick={() => handleEquip(paint)}
                disabled={busyPaintId !== null}
                aria-pressed={equipped}
                className={`w-full overflow-hidden rounded-lg border bg-surface-card text-left transition-colors disabled:cursor-not-allowed ${
                  equipped ? 'border-accent ring-2 ring-accent' : 'border-line hover:bg-surface-raised'
                } ${busyPaintId === paint.id ? 'opacity-60' : ''} ${focusRing}`}
              >
                <div className="flex aspect-square items-center justify-center bg-surface-raised">
                  {thumb || paint.render
                    ? <ItemImage render={paint.render} src={thumb} alt="" aspectRatio="square" />
                    : <Palette aria-hidden="true" className="h-8 w-8 text-ink-muted" />}
                </div>
                <div className="space-y-1 p-3">
                  <p className="truncate text-sm text-ink" title={paint.name}>{paint.name}</p>
                  {!!paint.is_default && <p className="text-sm text-ink-muted">Default</p>}
                  {equipped && (
                    <p className="flex items-center gap-1 text-sm font-semibold text-accent">
                      <Check aria-hidden="true" className="h-4 w-4" /> Equipped
                    </p>
                  )}
                </div>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
