import { Check, Ban } from 'lucide-react'
import Dialog from '../../ui/Dialog'
import { focusRing } from '../../ui/focusRing'
import { getStrongestMod, MOD_LABELS, formatModPct } from '../Mining/miningUtils'
import { SlotThumb } from './loadoutHelpers'

// One choice. The whole row chooses; a thumbnail sits beside the button, not
// inside it, so its own large-view button is never nested in another.
function Choice({ pressed, onClick, thumb, children }) {
  return (
    <li className={`relative flex min-h-11 items-center gap-3 rounded-lg border px-3 py-2 text-sm ${pressed ? 'border-accent bg-surface-raised' : 'border-line hover:bg-surface-raised'}`}>
      {thumb && <div className="relative z-10 shrink-0">{thumb}</div>}
      <button
        type="button"
        aria-pressed={pressed}
        onClick={onClick}
        className={`flex min-w-0 flex-1 items-center gap-3 text-left after:absolute after:inset-0 after:rounded-lg ${focusRing}`}
      >
        {children}
        {pressed && <Check aria-hidden="true" className="h-5 w-5 shrink-0 text-accent" />}
      </button>
    </li>
  )
}

// The facts for one module: its power multiplier and strongest modifier.
export function moduleFacts(gadget, isMining) {
  if (!isMining) return []
  const facts = []
  const mult = gadget.damage_multiplier
  if (mult && Math.abs(mult - 1) > 0.0001) facts.push(`Power ×${mult.toFixed(2)}`)
  const mod = getStrongestMod(gadget)
  if (mod && MOD_LABELS[mod.key]) facts.push(`${MOD_LABELS[mod.key]} ${formatModPct(mod.value)}`)
  return facts
}

/**
 * Choose the module (gadget) in one mining or salvage head slot. Choosing a
 * module, or Leave empty, applies it and closes.
 */
export default function GadgetPicker({ slotLabel, kind, compatible = [], installedUuid, onSelect, onClose }) {
  const isMining = kind === 'mining'
  const choose = (gadget) => { onSelect(gadget); onClose() }

  return (
    <Dialog
      title={`Choose a ${isMining ? 'mining' : 'salvage'} module`}
      description={`${slotLabel}. ${compatible.length} fit.`}
      open
      onOpenChange={(open) => { if (!open) onClose() }}
      sheetOnPhone
    >
      <ul className="space-y-2">
        <Choice pressed={!installedUuid} onClick={() => choose(null)}>
          <Ban aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-muted" />
          <span className="flex-1 text-ink">Leave empty</span>
        </Choice>
        {compatible.map((g) => {
          const facts = moduleFacts(g, isMining)
          return (
            <Choice key={g.uuid} pressed={g.uuid === installedUuid} onClick={() => choose(g)} thumb={<SlotThumb item={g} title={g.name} />}>
              <span className="min-w-0 flex-1">
                <span className="block text-ink">{g.name}</span>
                <span className="flex flex-wrap gap-x-3 text-ink-muted">
                  {g.size != null && <span>Size {g.size}</span>}
                  {facts.map((f) => <span key={f}>{f}</span>)}
                  <span className="text-ink">{g.price != null ? `${Math.round(g.price).toLocaleString()} aUEC` : 'Not sold'}</span>
                </span>
              </span>
            </Choice>
          )
        })}
      </ul>
      {compatible.length === 0 && <p className="mt-4 text-sm text-ink-muted">No modules fit this slot.</p>}
    </Dialog>
  )
}
