import ItemImage from '../../components/ItemImage'
import MaskIcon from '../../ui/MaskIcon'
import { focusRing } from '../../ui/focusRing'
import { useDroppable } from '@dnd-kit/core'
import { isValidTarget } from './dnd'
import { SLOT_FAMILY, labelForSlotKey as sharedLabelForSlotKey } from './portCapacity'

// The player's kit: one tile per slot, grouped Weapons, Armour, then the
// utility groups the equipped armour opens up. Each tile says what is in the
// slot and whether the player owns it, in words; clicking it puts the slot on
// the craft bench, and items dragged from Item Source drop onto it.

const ICON = (name) => `/inventory-assets/${name}.svg`

const FIXED_SLOT_GROUPS = [
  { label: 'Weapons', slots: ['primary', 'secondary', 'sidearm'] },
  { label: 'Armour', slots: ['helmet', 'core', 'arms', 'legs', 'backpack', 'undersuit'] },
]

const WEAPON_SLOTS = new Set(FIXED_SLOT_GROUPS[0].slots)
const ARMOUR_SLOTS = new Set(FIXED_SLOT_GROUPS[1].slots)

const SLOT_ICON = {
  primary: 'icon_common_primary_weapon',
  secondary: 'icon_common_secondary_weapon',
  sidearm: 'icon_common_sidearm',
  helmet: 'icon_common_helmet',
  core: 'PIT_Looting_Core_Icon',
  arms: 'icon_common_arms',
  legs: 'PIT_Looting_Legs_Icon',
  backpack: 'icon_common_backpack_small',
  undersuit: 'icon_common_under_suit',
  util_gadget: 'icon_common_gadgets',
  util_knife: 'icon_common_knife',
}

export const SLOT_LABEL = {
  primary: 'Primary',
  secondary: 'Secondary',
  sidearm: 'Sidearm',
  helmet: 'Helmet',
  core: 'Core',
  arms: 'Arms',
  legs: 'Legs',
  backpack: 'Backpack',
  undersuit: 'Undersuit',
  util_gadget: 'Gadget',
  util_knife: 'Knife',
}

// Ordinal utility families (grenade_N/mag_N/pen_N) share one icon per family;
// their names come from portCapacity.js.
const FAMILY_ICON = {
  grenades: 'icon_common_grenade',
  mags: 'Inv_filter_Icons_ammo',
  pens: 'icon_common_consumable',
}

function iconForSlotKey(slotKey) {
  if (SLOT_ICON[slotKey]) return SLOT_ICON[slotKey]
  const { family } = SLOT_FAMILY(slotKey)
  return FAMILY_ICON[family] || 'icon_common_gadgets'
}

export function labelForSlotKey(slotKey) {
  return SLOT_LABEL[slotKey] || sharedLabelForSlotKey(slotKey)
}

const range = (n) => Array.from({ length: Math.max(0, n) }, (_, i) => i + 1)

// Ordinal family slots (grenade_1.., mag_1.., pen_1..): rendered count is
// max(capacity, highest already-filled index). A capacity shrink (a lighter
// core) never deletes a filled tile; the tile past capacity shows as over.
function familySlots(prefix, family, capacityN, bySlot) {
  let maxIndex = capacityN || 0
  for (const key of Object.keys(bySlot)) {
    const f = SLOT_FAMILY(key)
    if (f.family === family && f.index > maxIndex) maxIndex = f.index
  }
  return range(maxIndex).map((i) => `${prefix}_${i}`)
}

// Singleton slots (util_gadget/util_knife): shown whenever capacity allows
// one, or a tile is already filled there.
function singletonSlot(slotKey, familyCapacity, bySlot) {
  return familyCapacity > 0 || bySlot[slotKey] ? [slotKey] : []
}

// The four utility groups from the armour-derived capacity. A group with no
// slots to show says which armour piece opens it.
function buildDynamicGroups(capacity, bySlot) {
  const cap = {
    grenades: capacity.grenades || 0,
    mags: capacity.mags || 0,
    pens: capacity.pens || 0,
    utilGadget: capacity.utilGadget || 0,
    utilKnife: capacity.utilKnife || 0,
  }
  return [
    { label: 'Grenades', family: 'grenades', needsHint: 'core', slots: familySlots('grenade', 'grenades', cap.grenades, bySlot) },
    { label: 'Pens', family: 'pens', needsHint: 'legs', slots: familySlots('pen', 'pens', cap.pens, bySlot) },
    {
      label: 'Utility',
      family: 'utility',
      needsHint: 'legs',
      slots: [
        ...singletonSlot('util_gadget', cap.utilGadget, bySlot),
        ...singletonSlot('util_knife', cap.utilKnife, bySlot),
      ],
    },
    { label: 'Mags', family: 'mags', needsHint: 'core', slots: familySlots('mag', 'mags', cap.mags, bySlot) },
  ]
}

const ATTACHMENT_PIPS = [
  { key: 'barrel', label: 'Barrel', icon: 'icon_common_weapon_attachment_barrel' },
  { key: 'optic', label: 'Optic', icon: 'icon_common_weapon_attachment_scope' },
  { key: 'underbarrel', label: 'Underbarrel', icon: 'icon_common_weapon_attachment_underbarrel' },
]

// Which attachment slots hold something: lit pips in the accent, empty ones
// muted. The tile's own name already says how many are fitted.
function AttachmentPips({ slotKey, attachments }) {
  const atts = attachments || {}
  return (
    <span className="flex gap-1" data-testid={`atts-${slotKey}`}>
      {ATTACHMENT_PIPS.map(({ key, label, icon }) => {
        const lit = Boolean(atts[key])
        return (
          <span
            key={key}
            data-testid={`pip-${slotKey}-${key}`}
            data-lit={lit ? 'true' : 'false'}
            className={`flex h-6 w-6 items-center justify-center rounded border ${lit ? 'border-accent text-accent' : 'border-line text-ink-muted opacity-60'}`}
          >
            <MaskIcon src={ICON(icon)} className="h-4 w-4" />
            <span className="sr-only">{label}{lit ? ' fitted' : ' empty'}</span>
          </span>
        )
      })}
    </span>
  )
}

function ownershipWords(owned, wishlisted) {
  if (owned) return 'Owned'
  if (wishlisted) return 'On your wishlist'
  return null
}

function SlotTile({ slotKey, entry, selected, onSelectSlot, activeDrag, dropCtx, capacity }) {
  const isWeapon = WEAPON_SLOTS.has(slotKey)
  const filled = Boolean(entry && entry.item_name)
  const owned = filled && Boolean(entry.owned)
  const wishlisted = filled && !owned && Boolean(entry.wishlisted)
  const label = labelForSlotKey(slotKey)

  const { family, index } = SLOT_FAMILY(slotKey)
  // A filled family tile past a shrunk capacity: kept, still clickable,
  // flagged so the player knows to sort it out.
  const overflow = filled && family != null && index > (capacity?.[family] || 0)

  // Weapon, armour and utility tiles are all drop targets for items dragged
  // from Item Source (a drop equips and saves at once).
  const isArmour = ARMOUR_SLOTS.has(slotKey)
  const isUtility = family != null
  const { setNodeRef, isOver } = useDroppable({
    id: `loadout-${slotKey}`,
    data: { kind: 'loadout-slot', slotKey },
    disabled: !isWeapon && !isArmour && !isUtility,
  })
  const validTarget = isValidTarget(activeDrag, { kind: 'loadout-slot', slotKey }, dropCtx)
  const status = ownershipWords(owned, wishlisted)

  const accessibleName = [
    `${label}: ${filled ? entry.item_name : 'empty'}`,
    status && status.toLowerCase(),
    overflow && 'over this armour\'s capacity',
  ].filter(Boolean).join(', ')

  const border = isOver && validTarget
    ? 'border-2 border-accent bg-surface-raised'
    : validTarget
      ? 'border-2 border-dashed border-accent'
      : selected
        ? 'border-2 border-accent bg-surface-raised'
        : overflow
          ? 'border-2 border-dashed border-ink'
          : filled
            ? 'border border-line'
            : 'border border-dashed border-line'

  return (
    <button
      ref={setNodeRef}
      type="button"
      data-testid={`slot-${slotKey}`}
      data-selected={selected ? 'true' : 'false'}
      data-overflow={overflow ? 'true' : 'false'}
      data-drop={validTarget ? 'valid' : undefined}
      onClick={() => onSelectSlot(slotKey)}
      aria-pressed={selected}
      aria-label={accessibleName}
      className={`flex min-h-28 min-w-0 flex-col items-start gap-1 rounded-lg bg-surface-card p-2 text-left transition-colors hover:bg-surface-raised ${border} ${focusRing}`}
    >
      <span className="flex w-full items-start gap-2">
        {filled && entry.render ? (
          // The equipped item's render; the whole tile is the button.
          <span className="block w-16 shrink-0">
            <ItemImage render={entry.render} alt={entry.item_name} aspectRatio="thumbnail" className="!bg-transparent" />
          </span>
        ) : (
          <MaskIcon
            src={ICON(iconForSlotKey(slotKey))}
            className={`h-8 w-8 ${selected || filled ? 'text-accent' : 'text-ink-muted'}`}
          />
        )}
      </span>
      <span className={`break-words text-sm ${filled ? 'font-semibold text-ink' : 'text-ink-muted'}`}>
        {filled ? entry.item_name : label}
      </span>
      {filled && <span className="text-sm text-ink-muted">{label}</span>}
      {status && <span className={`text-sm ${owned ? 'text-accent' : 'text-ink'}`}>{status}</span>}
      {overflow && <span className="text-sm text-ink">Over capacity</span>}
      {isWeapon && <AttachmentPips slotKey={slotKey} attachments={entry?.config?.attachments} />}
    </button>
  )
}

function GroupHint({ family, needsHint }) {
  return (
    <p
      data-testid={`group-hint-${family}`}
      className="rounded-lg border border-dashed border-line px-3 py-3 text-sm text-ink-muted"
    >
      This group needs {needsHint === 'core' ? 'core' : 'leg'} armour. Equip it to open these slots.
    </p>
  )
}

export default function MyLoadout({ loadout, selectedSlot, onSelectSlot, activeDrag = null, dropCtx = undefined, capacity = {} }) {
  const bySlot = {}
  for (const s of loadout?.slots || []) {
    bySlot[s.slot_key] = s
  }

  const groups = [...FIXED_SLOT_GROUPS, ...buildDynamicGroups(capacity, bySlot)]

  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <div key={group.label} className="space-y-2">
          <h3 className="text-base font-semibold text-ink">{group.label}</h3>
          {group.slots.length === 0 && group.needsHint ? (
            <GroupHint family={group.family} needsHint={group.needsHint} />
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3">
              {group.slots.map((slotKey) => (
                <SlotTile
                  key={slotKey}
                  slotKey={slotKey}
                  entry={bySlot[slotKey]}
                  selected={selectedSlot === slotKey}
                  capacity={capacity}
                  onSelectSlot={onSelectSlot}
                  activeDrag={activeDrag}
                  dropCtx={dropCtx}
                />
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
