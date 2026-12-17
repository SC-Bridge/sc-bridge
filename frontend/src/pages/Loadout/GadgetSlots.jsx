import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useHeadGadgets } from '../../hooks/useAPI'
import { focusRing } from '../../ui/focusRing'
import { computeEffectiveModifiers, MOD_KEYS, MOD_LABELS, MOD_POSITIVE_IS_GOOD, formatModPct } from '../Mining/miningUtils'
import GadgetPicker from './GadgetPicker'
import { SlotThumb } from './loadoutHelpers'

const changed = (v) => Math.abs(v) > 0.0001

// One figure of the combined effect, with better or worse said in words.
function Effect({ label, value, good }) {
  return (
    <li className="flex items-baseline gap-1">
      <span className="text-ink-muted">{label}</span>
      <span className="text-ink">{value}</span>
      <span className="text-ink-muted">({good ? 'better' : 'worse'})</span>
    </li>
  )
}

/**
 * The module slots of one mining laser or salvage head, as rows under the
 * head. Empty by default; choosing a row opens the module picker.
 * selections maps '<portName>#<index>' to a module uuid. Read-only without
 * onSelect.
 */
export default function GadgetSlots({ headUuid, portName, selections, onSelect }) {
  const { data } = useHeadGadgets(headUuid)
  const [openSlot, setOpenSlot] = useState(null)
  const editable = typeof onSelect === 'function'

  if (!data || !data.slots?.length) return null
  const kind = data.kind
  const isMining = kind === 'mining'
  const headName = data.head_name || 'Head'
  const slotKeyFor = (slot) => `${portName}#${slot.slot_index}`
  const emptyText = kind === 'salvage' ? 'Empty salvage slot' : 'Empty module slot'

  const chosen = data.slots
    .map((slot) => slot.compatible.find((c) => c.uuid === selections?.[slotKeyFor(slot)]))
    .filter(Boolean)
  const effective = isMining && chosen.length ? computeEffectiveModifiers(null, chosen, null) : null
  const activeMods = effective ? MOD_KEYS.filter((k) => changed(effective[k] || 0)) : []
  const dmgMult = isMining ? chosen.reduce((p, g) => p * (g.damage_multiplier || 1), 1) : 1

  return (
    <div className="pb-2 pl-6">
      <ul aria-label={`${headName} module slots`} className="space-y-1">
        {data.slots.map((slot) => {
          const installed = slot.compatible.find((c) => c.uuid === selections?.[slotKeyFor(slot)]) || null
          const label = installed ? (
            <>
              <span className="min-w-0 flex-1 truncate text-ink">{installed.name}</span>
              {installed.price != null && (
                <span className="shrink-0 text-ink-muted">{Math.round(installed.price).toLocaleString()} aUEC</span>
              )}
            </>
          ) : (
            <span className="flex items-center gap-1 text-ink-muted">
              {editable && <Plus aria-hidden="true" className="h-4 w-4" />}
              {emptyText}
            </span>
          )
          // The thumbnail sits beside the button, not inside it, so its own
          // large-view button is never nested; the button still covers the row.
          return (
            <li key={slot.slot_index} className={`relative flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm ${editable ? 'hover:bg-surface-raised' : ''}`}>
              <span className="w-14 shrink-0 text-ink-muted">Size {slot.max_size}</span>
              {installed && <div className="relative z-10 shrink-0"><SlotThumb item={installed} title={installed.name} /></div>}
              {editable ? (
                <button
                  type="button"
                  onClick={() => setOpenSlot(slot)}
                  aria-haspopup="dialog"
                  className={`flex min-w-0 flex-1 items-center gap-2 text-left after:absolute after:inset-0 after:rounded-lg ${focusRing}`}
                >
                  {label}
                </button>
              ) : (
                <div className="flex min-w-0 flex-1 items-center gap-2">{label}</div>
              )}
            </li>
          )
        })}
      </ul>

      {isMining && (activeMods.length > 0 || changed(dmgMult - 1)) && (
        <div className="mt-1 px-2 text-sm">
          <p className="text-ink-muted">With these modules</p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {changed(dmgMult - 1) && <Effect label="Power" value={`×${dmgMult.toFixed(2)}`} good={dmgMult >= 1} />}
            {activeMods.map((k) => {
              const val = effective[k]
              return <Effect key={k} label={MOD_LABELS[k]} value={formatModPct(val)} good={MOD_POSITIVE_IS_GOOD[k] ? val > 0 : val < 0} />
            })}
          </ul>
        </div>
      )}

      {openSlot && (
        <GadgetPicker
          slotLabel={`${headName}, slot ${openSlot.slot_index + 1}`}
          kind={kind}
          compatible={openSlot.compatible}
          installedUuid={selections?.[slotKeyFor(openSlot)] || null}
          onSelect={(g) => onSelect(slotKeyFor(openSlot), g, kind === 'salvage' ? 'salvage_gadget' : 'mining_gadget')}
          onClose={() => setOpenSlot(null)}
        />
      )}
    </div>
  )
}
