// frontend/src/pages/FpsLoadout/ItemBench.jsx
import { useEffect, useMemo, useRef, useState } from 'react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import QualitySlider from '../Crafting/QualitySlider'
import StatsGrid from './StatsGrid'
import ArmourStatsGrid from './ArmourStatsGrid'
import { getBenchAdapter } from './benchAdapters'
import { isCompatible, weaponAttachmentSlots, SLOT_LABEL } from './attachmentCompat'
import { isValidTarget } from './dnd'
import { resolveWeaponIcon } from './weaponIcon'
import RenderThumb from '../../components/RenderThumb'
import Button from '../../ui/Button'
import { focusRing } from '../../ui/focusRing'

// A bench attachment slot as a dnd-kit drop target. Marked when it is a
// valid target for the drag in flight, and filled when hovered.
function BenchDropZone({ slot, blueprint, activeDrag, equippedAtt, onToggle }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `bench-${slot}`,
    data: { kind: 'bench-slot', slot },
  })
  const valid = isValidTarget(activeDrag, { kind: 'bench-slot', slot }, { benchWeapon: blueprint })
  const border = isOver && valid ? 'border-2 border-accent bg-surface-raised'
    : valid ? 'border-2 border-dashed border-accent'
    : 'border border-dashed border-line'
  const label = SLOT_LABEL[slot] || slot
  return (
    <div ref={setNodeRef} data-testid={`dropzone-${slot}`} data-drop={valid ? 'valid' : undefined}
      className={`min-w-36 flex-1 rounded-lg px-3 py-2 ${border}`}>
      <div className="text-sm text-ink-muted">{label}</div>
      {equippedAtt ? (
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-ink">{equippedAtt.name}</span>
          <Button variant="quiet" onClick={() => onToggle(equippedAtt)} aria-label={`Remove from ${label}`}>Remove</Button>
        </span>
      ) : (
        <span className="text-sm text-ink-muted">Empty. Drag one here or choose it in Item source.</span>
      )}
    </div>
  )
}

// The bench header doubles as a drag handle for the whole current build
// (item, material qualities and attachments): drop it on a loadout slot to
// save it there. "Set to loadout" does the same without dragging. The
// container works out the live config on drop.
function BenchComboHandle({ url, displayName, blueprint }) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({
    id: 'bench-combo',
    data: { kind: 'bench-combo' },
  })
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      data-testid="bench-combo-handle"
      className={`flex cursor-grab touch-none flex-wrap items-center gap-3 rounded-lg ${isDragging ? 'opacity-40' : ''} ${focusRing}`}
      title="Drag onto a loadout slot to save this build there"
    >
      {blueprint?.render
        ? (
          <span className="block w-24 shrink-0">
            <RenderThumb render={blueprint.render} kind={blueprint.render_variants_kind} itemKey={blueprint.render_item_key}
              variant={blueprint.render_variant ?? ''} title={displayName} aspectRatio="thumbnail" />
          </span>
        )
        : url
          ? <img src={url} alt={displayName} className="h-12 w-24 object-contain" />
          : null}
      <span className="min-w-0 flex-1">
        <h3 className="break-words text-lg font-semibold text-ink">{displayName}</h3>
        <span className="block select-none text-sm text-ink-muted">Drag onto a slot to save it there</span>
      </span>
    </div>
  )
}

const defaultQ = (slots) => Object.fromEntries((slots || []).map((_, i) => [i, 500]))

function qualitiesFromConfig(slots, config) {
  const q = defaultQ(slots)
  if (config?.qualities) for (const [k, v] of Object.entries(config.qualities)) q[Number(k)] = Number(v)
  return q
}

function sameQualities(a, b) {
  const ka = Object.keys(a || {})
  const kb = Object.keys(b || {})
  if (ka.length !== kb.length) return false
  return ka.every((k) => Number(a[k]) === Number((b || {})[k]))
}

export default function ItemBench({ kind = 'weapon', blueprint, attachments = [], initialConfig = null, onConfigChange, equipRequest = null, activeDrag = null }) {
  const adapter = getBenchAdapter(kind)
  const slots = blueprint?.slots || []
  const [qualities, setQualities] = useState(() => qualitiesFromConfig(slots, initialConfig))
  const [equipped, setEquipped] = useState(() => initialConfig?.attachments || {}) // { [slotType]: attachmentUuid }
  // The saved build a loaded config came from — the preview diverges once a slider moves off these.
  const baseline = useRef(initialConfig ? { qualities: qualitiesFromConfig(slots, initialConfig), name: initialConfig.name } : null)
  // Guards against re-firing the same equip request when unrelated props change.
  const equipSeqRef = useRef(0)

  // Reset when the weapon identity changes or a different saved build is loaded.
  useEffect(() => {
    const newSlots = blueprint?.slots || []
    setQualities(qualitiesFromConfig(newSlots, initialConfig))
    setEquipped(initialConfig?.attachments || {})
    baseline.current = initialConfig ? { qualities: qualitiesFromConfig(newSlots, initialConfig), name: initialConfig.name } : null
  }, [blueprint?.name, initialConfig])

  // An attachment was dropped on one of this bench's slots (the DndContext
  // lives in the container; it signals the drop here via a seq-bumped request).
  useEffect(() => {
    if (!adapter.hasAttachments) return
    if (!equipRequest || equipRequest.seq === equipSeqRef.current) return
    equipSeqRef.current = equipRequest.seq
    const att = attachments.find((a) => a.uuid === equipRequest.uuid)
    if (att && att.slot && isCompatible(blueprint, att)) {
      setEquipped((prev) => ({ ...prev, [att.slot]: att.uuid }))
    }
  }, [adapter.hasAttachments, equipRequest, attachments, blueprint])

  // Surface the live config so a parent can save it.
  useEffect(() => {
    if (onConfigChange) onConfigChange({ qualities, attachments: equipped })
  }, [qualities, equipped, onConfigChange])

  const equippedList = useMemo(
    () => Object.values(equipped).map((uuid) => attachments.find((a) => a.uuid === uuid)).filter(Boolean),
    [equipped, attachments],
  )

  const stats = useMemo(() => {
    if (!blueprint) return null
    return adapter.computeStats(blueprint, qualities, equippedList)
  }, [adapter, blueprint, qualities, equippedList])

  if (!blueprint) {
    return <p className="py-8 text-center text-base text-ink-muted">Select {kind === 'armour' ? 'an armour piece' : 'a weapon'} to begin.</p>
  }

  const toggle = (att) => setEquipped((prev) => {
    const next = { ...prev }
    if (next[att.slot] === att.uuid) delete next[att.slot]
    else next[att.slot] = att.uuid
    return next
  })

  const diverged = baseline.current && !sameQualities(qualities, baseline.current.qualities)

  // The item's render comes first (weapons and armour); without one, the
  // weapon's loadout icon (base_stats.loadout_icon), else just the name.
  const { url } = kind === 'weapon' ? resolveWeaponIcon({ ...blueprint, icon_url: blueprint.base_stats?.loadout_icon }) : { url: null }
  // blueprint.name from useCrafting is the raw internal name (e.g. "Behr Lmg Ballistic 01");
  // the friendly, player-facing name lives at base_stats.item_name (e.g. "FS-9 LMG").
  const displayName = blueprint.base_stats?.item_name || blueprint.name

  // The attachment slots this weapon exposes (optic/barrel/underbarrel), from
  // its ports, falling back to the available attachments' slots.
  const slotNames = adapter.hasAttachments ? weaponAttachmentSlots(blueprint, attachments) : []

  return (
    <div className="space-y-5">
      <BenchComboHandle url={url} displayName={displayName} blueprint={blueprint} />

      {diverged && (
        <p className="rounded-lg border border-line bg-surface-raised px-3 py-2 text-sm text-ink">
          Preview only. These stats no longer match your saved {kind === 'armour' ? 'armour' : 'weapon'} &ldquo;{baseline.current.name}&rdquo;.
        </p>
      )}

      <div>
        <h4 className="mb-2 text-base font-semibold text-ink">Crafting materials</h4>
        <div className="grid grid-cols-1 gap-3 2xl:grid-cols-2">
          {slots.map((slot, i) => (
            <QualitySlider key={i} slot={slot} value={qualities[i] ?? 500}
              onChange={(v) => setQualities((q) => ({ ...q, [i]: v }))} />
          ))}
        </div>
      </div>

      {slotNames.length > 0 && (
        <div>
          <h4 className="mb-2 text-base font-semibold text-ink">Attachment slots</h4>
          <div className="flex flex-wrap gap-2">
            {slotNames.map((slot) => (
              <BenchDropZone key={slot} slot={slot} blueprint={blueprint} activeDrag={activeDrag}
                equippedAtt={attachments.find((a) => a.uuid === equipped[slot])} onToggle={toggle} />
            ))}
          </div>
        </div>
      )}

      <div>
        <h4 className="mb-2 text-base font-semibold text-ink">Stats</h4>
        {kind === 'armour' ? <ArmourStatsGrid baseStats={blueprint.base_stats} stats={stats} /> : <StatsGrid baseStats={blueprint.base_stats} stats={stats} />}
      </div>
    </div>
  )
}
