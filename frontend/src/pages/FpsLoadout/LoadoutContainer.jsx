// frontend/src/pages/FpsLoadout/LoadoutContainer.jsx
//
// Orchestrator for the FPS Loadout page: wires the paperdoll (MyLoadout), the
// item bench, the catalog (ItemSource) and the summary (LoadoutStats)
// together against the /fps-loadouts + weapon-bench APIs. Absorbs the old
// WeaponBenchContainer's weapon/attachment resolution and saved-build flow,
// generalized (issue 200, slice 2) to also drive armour pieces through ItemBench.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext, DragOverlay, PointerSensor, useSensor, useSensors, useDroppable,
  pointerWithin, rectIntersection,
} from '@dnd-kit/core'
import {
  useFpsLoadouts, createFpsLoadout, putLoadoutSlot, duplicateFpsLoadout,
  useCrafting, useWeaponBench, useItemBuilds, createItemBuild, deleteItemBuild,
  useUserBlueprints, useUtilityItems,
  useLootCollection, useLootWishlist,
} from '../../hooks/useAPI'
import { useSession } from '../../lib/auth-client'
import MyLoadout, { labelForSlotKey } from './MyLoadout'
import ItemBench from './ItemBench'
import SavedBuilds from './SavedBuilds'
import ItemSource from './ItemSource'
import LoadoutStats from './LoadoutStats'
import { combinedMultipliers, computeBenchStats } from './weaponBenchStats'
import { getBenchAdapter } from './benchAdapters'
import { attachmentSlot } from './attachmentCompat'
import { isValidTarget, resolveDrop, resolveDropFromCollisions, mergeAttachmentIntoConfig } from './dnd'
import { portCapacity } from './portCapacity'
import Button from '../../ui/Button'
import Select from '../../ui/Select'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'

// Forgiving collision: prefer the droppable directly under the pointer, but
// fall back to any droppable the dragged rect overlaps — so a near-miss on a
// small slot still lands instead of silently cancelling.
function forgivingCollision(args) {
  const within = pointerWithin(args)
  return within.length > 0 ? within : rectIntersection(args)
}

// Palette lifted from the FPS loadout visual system (see MyLoadout.jsx / mock v5).
const WEAPON_SLOTS = new Set(['primary', 'secondary', 'sidearm'])
const ARMOUR_SLOTS = new Set(['helmet', 'core', 'arms', 'legs', 'backpack', 'undersuit'])
const ARMOUR_STAT_SLOT_KEYS = ['helmet', 'core', 'arms', 'legs', 'undersuit']
const STAT_SLOT_KEYS = ['primary', 'secondary', 'sidearm']

// Shown when the signed-in user has no saved loadout yet — a transient,
// in-memory stand-in so the paperdoll/bench/source still render sensibly.
const EMPTY_LOADOUT = { id: null, name: 'Unsaved loadout', slots: [] }

// The loadout bar: which loadout is open, and making a new one or a copy.
function LoadoutBar({ loadouts, currentLoadoutId, onSelect, onNew, onDuplicate, duplicating, newLoadoutError }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        {loadouts.length > 0 ? (
          <Select
            label="Loadout"
            value={currentLoadoutId == null ? '' : String(currentLoadoutId)}
            onChange={(v) => onSelect(Number(v))}
            options={loadouts.map((l) => ({ value: String(l.id), label: l.name }))}
            className="w-full sm:w-72"
          />
        ) : (
          <p className="min-w-0 flex-1 text-base text-ink-muted">
            You have no saved loadout yet. Setting an item into a slot creates one.
          </p>
        )}
        <Button variant="secondary" data-testid="duplicate-loadout" onClick={onDuplicate}
          disabled={!currentLoadoutId || duplicating}>
          Duplicate
        </Button>
        <Button variant="secondary" data-testid="new-loadout" onClick={onNew}>New loadout</Button>
      </div>
      {newLoadoutError && (
        <p role="alert" data-testid="new-loadout-error" className="text-sm text-ink">{newLoadoutError}</p>
      )}
    </div>
  )
}

// Save feedback: a status line for a save that landed, an alert with a
// Dismiss button for one that did not.
function SaveMessage({ flash, onDismiss }) {
  if (!flash) return null
  if (flash.type === 'ok') {
    return (
      <p role="status" data-testid="save-flash" className="rounded-lg border border-line bg-surface-card px-4 py-3 text-base text-ink">
        {flash.msg}
      </p>
    )
  }
  return (
    <div role="alert" data-testid="save-flash" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-ink bg-surface-card px-4 py-3">
      <p className="text-base text-ink">{flash.msg}</p>
      <Button variant="quiet" onClick={onDismiss}>Dismiss</Button>
    </div>
  )
}

function Panel({ id, title, note, children, className = '', panelRef, ...rest }) {
  return (
    <section ref={panelRef} aria-labelledby={id} className={`min-w-0 space-y-4 rounded-xl border border-line bg-surface-card p-4 ${className}`} {...rest}>
      <div>
        <h2 id={id} className="text-lg font-semibold text-ink">{title}</h2>
        {note && <p className="text-sm text-ink-muted">{note}</p>}
      </div>
      {children}
    </section>
  )
}

export default function LoadoutContainer() {
  const { data: session } = useSession()
  const isAuthed = !!session?.user

  const loadoutsQ = useFpsLoadouts()
  const craftingQ = useCrafting()
  const benchQ = useWeaponBench()
  const buildsQ = useItemBuilds()
  const blueprintsQ = useUserBlueprints()
  const utilityQ = useUtilityItems()
  const collectionQ = useLootCollection(isAuthed)
  const wishlistQ = useLootWishlist(isAuthed)

  const [currentLoadoutId, setCurrentLoadoutId] = useState(null)
  const [selectedSlot, setSelectedSlot] = useState('primary')
  // Transient bench override — set when the user picks a weapon/build from
  // ItemSource or drops one on the bench, before "Set to loadout" commits it.
  // Scoped to a slot: it only applies while that slot is selected.
  const [pickState, setPickState] = useState(null) // { slotKey, itemUuid, buildId, config }
  const pick = pickState && pickState.slotKey === selectedSlot ? pickState : null
  // Live drag payload while a dnd-kit drag is in flight (drives target highlights
  // + the DragOverlay ghost); equipRequest tells the bench to equip an attachment
  // after a successful drop (seq bumps so the same attachment can be re-dropped).
  const [activeDrag, setActiveDrag] = useState(null)
  const [equipRequest, setEquipRequest] = useState(null) // { uuid, seq }
  const equipSeqRef = useRef(0)
  const [saving, setSaving] = useState(false)
  const [newLoadoutError, setNewLoadoutError] = useState(null)
  const [duplicating, setDuplicating] = useState(false)
  // Save feedback — every persist attempt flashes "Saved ✓" or the error, so
  // a failed save is never silent again.
  const [saveFlash, setSaveFlash] = useState(null) // { type: 'ok'|'err', msg }
  const flashTimerRef = useRef(null)
  const flash = (type, msg) => {
    clearTimeout(flashTimerRef.current)
    setSaveFlash({ type, msg })
    if (type === 'ok') flashTimerRef.current = setTimeout(() => setSaveFlash(null), 2500)
  }
  const liveConfigRef = useRef({ qualities: {}, attachments: {} })

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))

  const loadouts = loadoutsQ.data?.items || []

  // Default to the user's first loadout once it loads.
  useEffect(() => {
    if (currentLoadoutId == null && loadouts.length > 0) setCurrentLoadoutId(loadouts[0].id)
  }, [loadouts, currentLoadoutId])

  // Picks don't carry across loadouts; equip signals don't carry across slots.
  useEffect(() => { setPickState(null); setEquipRequest(null) }, [currentLoadoutId])
  useEffect(() => { setEquipRequest(null) }, [selectedSlot])

  const currentLoadout = loadouts.find((l) => l.id === currentLoadoutId) || EMPTY_LOADOUT

  const weapons = useMemo(
    () => (craftingQ.data?.blueprints || []).filter((b) =>
      b.type === 'weapons' && (b.slots?.length > 0) && b.base_stats && b.base_stats.ammo_capacity != null
      // Named/skin variants (e.g. FS-9 "Blacklist" LMG) and $templates entries aren't
      // independently craftable — only base weapons (e.g. FS-9 LMG) are.
      && !(b.base_stats?.item_name || b.name || '').includes('"')
      && b.sub_type !== '$templates'),
    [craftingQ.data],
  )
  // Map each attachment onto one of the three modelled bench slots
  // (optic/barrel/underbarrel) from its real port type. Magazines and other
  // unmodelled port types resolve to null and are dropped — they'd otherwise
  // all collapse into a single slot.
  const attachments = useMemo(
    () => (benchQ.data?.attachments || [])
      .map((a) => ({ ...a, uuid: a.uuid || String(a.id), slot: attachmentSlot(a) }))
      .filter((a) => a.slot != null),
    [benchQ.data],
  )
  const allBuilds = buildsQ.data?.items || []
  const weaponBuilds = useMemo(() => allBuilds.filter((b) => b.kind === 'weapon'), [allBuilds])
  const armourBuilds = useMemo(() => allBuilds.filter((b) => b.kind === 'armour'), [allBuilds])

  // Armour catalog — mirrors the weapons memo above, filtered to craftable
  // base armour pieces (named/skin variants and $templates excluded).
  const armours = useMemo(
    () => (craftingQ.data?.blueprints || []).filter((b) =>
      b.type === 'armour' && (b.slots?.length > 0) && b.base_stats
      && b.base_stats.armour_slot != null
      && !(b.base_stats?.item_name || b.name || '').includes('"')
      && b.sub_type !== '$templates'),
    [craftingQ.data],
  )

  // Default weapon for the bench when nothing is saved/picked yet — the FS-9
  // LMG, so a fresh slot doesn't land on whatever weapon sorts first
  // alphabetically (previously a crossbow).
  const defaultWeapon = useMemo(() => {
    const exact = weapons.find((w) => (w.base_stats?.item_name || '') === 'FS-9 LMG')
    if (exact) return exact
    const partial = weapons.find((w) => (w.base_stats?.item_name || '').includes('FS-9'))
    return partial || weapons[0] || null
  }, [weapons])

  const ownership = useMemo(() => {
    const owned = new Set((collectionQ.data || []).map((c) => c.loot_uuid))
    const wishlisted = new Set((wishlistQ.data || []).map((w) => w.uuid))
    return { owned, wishlisted }
  }, [collectionQ.data, wishlistQ.data])

  // Utility catalog, deduped by name (loot_map carries duplicate rows for
  // colour/paint variants that share a display name). Ownership-aware: if any
  // duplicate's uuid is in the collection/wishlist, keep THAT row so the
  // ✓/◇ badge reflects what the user actually tracked.
  const utilityItems = useMemo(() => {
    const byName = new Map()
    for (const item of utilityQ.data?.items || []) {
      const existing = byName.get(item.name)
      const tracked = ownership.owned.has(item.uuid) || ownership.wishlisted.has(item.uuid)
      const existingTracked = existing && (ownership.owned.has(existing.uuid) || ownership.wishlisted.has(existing.uuid))
      if (!existing || (tracked && !existingTracked)) byName.set(item.name, item)
    }
    return [...byName.values()]
  }, [utilityQ.data, ownership])

  // Utility items filtered by util_slot, split from the main catalog because
  // knives equip via { kind: 'melee' } (util_knife) rather than
  // { kind: 'utility' } — ItemSource renders them under their own Knife pill.
  const knives = useMemo(() => utilityItems.filter((u) => u.util_slot === 'knife'), [utilityItems])
  const nonKnifeUtility = useMemo(() => utilityItems.filter((u) => u.util_slot !== 'knife'), [utilityItems])
  const magazines = benchQ.data?.magazines || []

  // Capacity flows from the equipped core + legs armour (portCapacity) —
  // drives MyLoadout's dynamic utility groups and every drop's validity.
  const corePiece = useMemo(() => {
    const slot = currentLoadout.slots?.find((s) => s.slot_key === 'core')
    return slot?.item_uuid ? armours.find((a) => a.uuid === slot.item_uuid) || null : null
  }, [currentLoadout, armours])
  const legsPiece = useMemo(() => {
    const slot = currentLoadout.slots?.find((s) => s.slot_key === 'legs')
    return slot?.item_uuid ? armours.find((a) => a.uuid === slot.item_uuid) || null : null
  }, [currentLoadout, armours])
  const capacity = useMemo(() => portCapacity(corePiece, legsPiece), [corePiece, legsPiece])

  const savedSlot = currentLoadout.slots?.find((s) => s.slot_key === selectedSlot) || null
  const isWeaponSlot = WEAPON_SLOTS.has(selectedSlot)
  const isArmourSlot = ARMOUR_SLOTS.has(selectedSlot)
  const benchKind = isArmourSlot ? 'armour' : 'weapon'
  const benchCatalog = isArmourSlot ? armours : weapons

  // Resolve which blueprint the bench should show: a transient pick wins,
  // then the loadout's saved item for this slot, then (weapon slots only) the
  // default weapon so the bench isn't empty. Armour slots show the empty
  // state until something is picked/saved — no forced default piece.
  const activeItemUuid = pick?.itemUuid ?? savedSlot?.item_uuid ?? (isArmourSlot ? null : defaultWeapon?.uuid) ?? null
  const blueprint = (isWeaponSlot || isArmourSlot) ? (benchCatalog.find((w) => w.uuid === activeItemUuid) || null) : null
  // Memoized so ItemBench (which resets its in-progress edits whenever this
  // reference changes) only resets when the selected slot's source item
  // actually changes — not on every unrelated re-render (e.g. after Save
  // build triggers buildsQ.refetch()).
  const savedSlotConfigJSON = JSON.stringify(savedSlot?.config ?? null)
  const initialConfig = useMemo(() => {
    if (pick) return pick.config
    if (!savedSlot?.item_uuid) return null
    return { ...(savedSlot.config || {}), name: savedSlot.item_name }
    // Deps: savedSlotConfigJSON stands in for savedSlot.config (stable string vs. new object each render).
  }, [pick, savedSlot?.item_uuid, savedSlot?.item_name, savedSlotConfigJSON])

  // Saved weapon blueprint per paperdoll slot — drives drop validation for
  // attachments dragged straight onto a loadout tile (a 16x scope must fit
  // THAT slot's weapon, not whatever's on the bench).
  const slotWeapons = useMemo(() => {
    const out = {}
    for (const s of currentLoadout.slots || []) {
      if (!s.item_uuid) continue
      if (!WEAPON_SLOTS.has(s.slot_key)) continue
      const bp = weapons.find((w) => w.uuid === s.item_uuid)
      if (bp) out[s.slot_key] = bp
    }
    return out
  }, [currentLoadout, weapons])

  const dropCtx = useMemo(() => ({ benchWeapon: blueprint, benchKind, slotWeapons, capacity }), [blueprint, benchKind, slotWeapons, capacity])

  // The whole bench panel accepts weapon/build drops (load-to-bench preview).
  const benchDrop = useDroppable({ id: 'bench', data: { kind: 'bench' } })
  const benchIsValidTarget = isValidTarget(activeDrag, { kind: 'bench' }, dropCtx)

  const buildsForBench = useMemo(
    () => (benchKind === 'armour' ? armourBuilds : weaponBuilds).filter((b) => b.item_uuid === blueprint?.uuid),
    [benchKind, armourBuilds, weaponBuilds, blueprint],
  )

  // All of the user's saved weapon-bench builds, enriched with their weapon's friendly
  // name so a build for a weapon other than the one currently on the bench is still
  // identifiable when it surfaces via Item Source search (see buildsForSource below).
  const weaponBuildsForSource = useMemo(
    () => weaponBuilds.map((b) => {
      const bp = weapons.find((w) => w.uuid === b.item_uuid)
      return { ...b, weaponName: bp ? (bp.base_stats?.item_name || bp.name) : null }
    }),
    [weaponBuilds, weapons],
  )

  // Armour builds enriched with their piece's friendly name + armour_slot —
  // armourSlot feeds dnd validation (a build only lands on its own tile).
  const armourBuildsForSource = useMemo(
    () => armourBuilds.map((b) => {
      const bp = armours.find((a) => a.uuid === b.item_uuid)
      return { ...b, itemName: bp ? (bp.base_stats?.item_name || bp.name) : null, armourSlot: bp?.base_stats?.armour_slot ?? null }
    }),
    [armourBuilds, armours],
  )

  // Quality-sim "designs" saved from the Crafting page (user_blueprint_builds via
  // createBlueprintBuild) — these never appeared in the loadout's Item Source before,
  // even though they're a legitimate saved config for a weapon. One entry per named
  // build, plus the legacy top-level quality_config (pre-named-builds saves) if present.
  const craftingDesigns = useMemo(() => {
    const items = blueprintsQ.data?.items || []
    const out = []
    for (const item of items) {
      const weaponName = item.item_name
      for (const build of item.builds || []) {
        out.push({
          id: `bp-${item.blueprint_uuid}-${build.id}`,
          name: build.name || weaponName,
          weaponUuid: item.blueprint_uuid,
          weaponName,
          config: { qualities: build.quality_config, attachments: {} },
        })
      }
      if (item.quality_config) {
        out.push({
          id: `bp-${item.blueprint_uuid}-legacy`,
          name: weaponName,
          weaponUuid: item.blueprint_uuid,
          weaponName,
          config: { qualities: item.quality_config, attachments: {} },
        })
      }
    }
    return out
  }, [blueprintsQ.data])

  // Combined list handed to ItemSource — crafting designs first (they're the newer,
  // more-often-used source), weapon-bench builds after.
  const buildsForSource = useMemo(
    () => [...craftingDesigns, ...weaponBuildsForSource],
    [craftingDesigns, weaponBuildsForSource],
  )

  const onConfigChange = useCallback((cfg) => { liveConfigRef.current = cfg }, [])

  const handlePick = (item) => {
    if (!item) return
    // A saved design/build — either a user_item_builds row (item_uuid) or a
    // crafting-page quality-sim build surfaced via useUserBlueprints (weaponUuid).
    // Either way: load that design's own item into the bench (not whatever's
    // currently loaded) plus its exact config.
    const buildUuid = item.item_uuid || item.weaponUuid
    if (buildUuid) {
      // Only user_item_builds rows have a persistable build id worth carrying
      // into "Set to loadout" — crafting designs aren't rows in that table.
      const buildId = item.item_uuid ? item.id : null
      // Armour builds jump to their own piece's slot (mirrors the drop paths'
      // load-bench/equip-build routing); weapon builds/designs jump to a
      // weapon slot — staying on selectedSlot if it's already one (the three
      // weapon slots are interchangeable), else 'primary' (mirrors load-bench;
      // picking a weapon while an armour slot is selected can't resolve in
      // the armour benchCatalog otherwise, and the bench appears dead).
      const targetSlot = item.kind === 'armour'
        ? (item.armourSlot ?? selectedSlot)
        : (WEAPON_SLOTS.has(selectedSlot) ? selectedSlot : 'primary')
      setPickState({ slotKey: targetSlot, itemUuid: buildUuid, buildId, config: { ...(item.config || {}), name: item.name } })
      setSelectedSlot(targetSlot)
    } else if (item.uuid && item.base_stats) {
      // A plain weapon/armour catalog blueprint — reset to a fresh config.
      // Armour pieces jump to their own slot (mirrors equip-armour's drop
      // semantics); weapons jump to a weapon slot the same way builds do above.
      const targetSlot = item.base_stats.armour_slot != null
        ? item.base_stats.armour_slot
        : (WEAPON_SLOTS.has(selectedSlot) ? selectedSlot : 'primary')
      setPickState({ slotKey: targetSlot, itemUuid: item.uuid, buildId: null, config: null })
      setSelectedSlot(targetSlot)
    }
    // Attachment picks (Item Source → Attach) aren't auto-equipped here —
    // the bench's own drag/click UI on its attachment slots handles that.
  }

  const handleNewLoadout = async () => {
    setNewLoadoutError(null)
    try {
      const created = await createFpsLoadout({ name: `Loadout ${loadouts.length + 1}` })
      await loadoutsQ.refetch()
      setCurrentLoadoutId(created.id)
    } catch (err) {
      setNewLoadoutError("The new loadout wasn't created. Try again.")
    }
  }

  const handleDuplicate = async () => {
    if (!currentLoadoutId) return
    setDuplicating(true)
    try {
      const result = await duplicateFpsLoadout(currentLoadoutId)
      await loadoutsQ.refetch()
      setCurrentLoadoutId(result.id)
    } catch (err) {
      flash('err', "The loadout wasn't duplicated. Try again.")
    } finally {
      setDuplicating(false)
    }
  }

  // Persist an item into a loadout slot, creating the loadout on first save.
  // Every attempt reports through the save flash — success or failure, the
  // user always sees what happened. Returns true when the save landed.
  const persistSlot = async (slotKey, payload) => {
    setSaving(true)
    try {
      let loadoutId = currentLoadoutId
      if (!loadoutId) {
        const created = await createFpsLoadout({ name: 'My Loadout' })
        loadoutId = created.id
        setCurrentLoadoutId(loadoutId)
      }
      await putLoadoutSlot(loadoutId, slotKey, payload)
      await loadoutsQ.refetch()
      flash('ok', `Saved ${payload.itemName || 'the item'} to ${labelForSlotKey(slotKey)}.`)
      return true
    } catch (err) {
      flash('err', "The loadout didn't save. Try again.")
      return false
    } finally {
      setSaving(false)
    }
  }

  const handleSetToLoadout = async () => {
    if (!blueprint) return
    const ok = await persistSlot(selectedSlot, {
      itemUuid: blueprint.uuid,
      itemName: blueprint.base_stats?.item_name || blueprint.name,
      itemBuildId: pick?.buildId ?? null,
      config: liveConfigRef.current,
    })
    if (ok) setPickState(null)
  }

  const handleDragStart = (e) => setActiveDrag(e.active?.data?.current || null)
  const handleDragCancel = () => setActiveDrag(null)

  const handleDragEnd = async (e) => {
    setActiveDrag(null)
    const drag = e.active?.data?.current
    // Walk ALL collisions for the first valid combination — droppables nest
    // (bench-slot zones inside the bench panel), and `over` alone is just the
    // top hit, which may be the invalid outer container.
    const action = resolveDropFromCollisions(drag, e.collisions, dropCtx)
      || resolveDrop(drag, e.over?.data?.current, dropCtx)
    if (!action) return
    if (action.type === 'equip-attachment') {
      // The bench owns equipped state — signal it (seq-guarded so the same
      // attachment can be dropped again after removal).
      equipSeqRef.current += 1
      setEquipRequest({ uuid: action.attachment.uuid, seq: equipSeqRef.current })
      return
    }
    if (action.type === 'equip-weapon') {
      // Approved UX: dropping a weapon on a paperdoll slot equips + saves it
      // immediately (fresh default config); the bench then loads it for tuning.
      const w = action.weapon
      await persistSlot(action.slotKey, {
        itemUuid: w.uuid,
        itemName: w.base_stats?.item_name || w.name,
        itemBuildId: null,
        config: { qualities: {}, attachments: {} },
      })
      setSelectedSlot(action.slotKey)
      return
    }
    if (action.type === 'equip-armour') {
      const a = action.armour
      await persistSlot(action.slotKey, {
        itemUuid: a.uuid,
        itemName: a.base_stats?.item_name || a.name,
        itemBuildId: null,
        config: { qualities: {} },
      })
      setSelectedSlot(action.slotKey)
      return
    }
    if (action.type === 'equip-build') {
      const b = action.build
      const catalog = b.kind === 'armour' ? armours : weapons
      const itemUuid = b.item_uuid || b.weaponUuid
      const bp = catalog.find((x) => x.uuid === itemUuid)
      if (!bp) return
      await persistSlot(action.slotKey, {
        itemUuid: bp.uuid,
        itemName: bp.base_stats?.item_name || bp.name,
        // Only user_item_builds rows have a persistable build id.
        itemBuildId: b.item_uuid ? b.id : null,
        config: { ...(b.config || {}), name: b.name },
      })
      setSelectedSlot(action.slotKey)
      return
    }
    if (action.type === 'equip-bench-combo') {
      // The bench header dragged onto a weapon/armour slot: save the bench's
      // current item WITH its live sliders + attachments into that slot.
      if (!blueprint) return
      await persistSlot(action.slotKey, {
        itemUuid: blueprint.uuid,
        itemName: blueprint.base_stats?.item_name || blueprint.name,
        itemBuildId: pick?.buildId ?? null,
        config: liveConfigRef.current,
      })
      setSelectedSlot(action.slotKey)
      return
    }
    if (action.type === 'equip-utility') {
      // A utility item onto its matching paperdoll slot (no bench config —
      // medical/gadget/throwable items aren't craft-tunable in slice 1).
      await persistSlot(action.slotKey, {
        itemUuid: action.item.uuid,
        itemName: action.item.name,
        itemBuildId: null,
        config: null,
      })
      setSelectedSlot(action.slotKey)
      return
    }
    if (action.type === 'equip-melee') {
      // A knife onto util_knife — same no-bench-config treatment as utility items.
      await persistSlot(action.slotKey, {
        itemUuid: action.item.uuid,
        itemName: action.item.name,
        itemBuildId: null,
        config: null,
      })
      setSelectedSlot(action.slotKey)
      return
    }
    if (action.type === 'equip-magazine') {
      // A magazine onto a mag_* slot — same no-bench-config treatment.
      await persistSlot(action.slotKey, {
        itemUuid: action.magazine.uuid,
        itemName: action.magazine.name,
        itemBuildId: null,
        config: null,
      })
      setSelectedSlot(action.slotKey)
      return
    }
    if (action.type === 'equip-attachment-to-slot') {
      // An attachment dropped straight onto a filled paperdoll weapon tile:
      // merge it into that slot's SAVED config (validated against that slot's
      // weapon in resolveDrop) and persist immediately.
      const slot = currentLoadout.slots?.find((s) => s.slot_key === action.slotKey)
      if (!slot?.item_uuid) return
      await persistSlot(action.slotKey, {
        itemUuid: slot.item_uuid,
        itemName: slot.item_name,
        itemBuildId: slot.item_build_id ?? null,
        config: mergeAttachmentIntoConfig(slot.config, action.attachment),
      })
      return
    }
    if (action.type === 'load-bench') {
      // A weapon/armour/build dropped onto the bench: LOAD it for tuning —
      // preview only, nothing saved until "Set to loadout" (or a drag to a slot).
      if (action.weapon) {
        const targetSlot = WEAPON_SLOTS.has(selectedSlot) ? selectedSlot : 'primary'
        setPickState({ slotKey: targetSlot, itemUuid: action.weapon.uuid, buildId: null, config: null })
        setSelectedSlot(targetSlot)
        return
      }
      if (action.armour) {
        const armourSlot = action.armour.base_stats?.armour_slot
        const targetSlot = selectedSlot === armourSlot ? selectedSlot : (armourSlot || selectedSlot)
        setPickState({ slotKey: targetSlot, itemUuid: action.armour.uuid, buildId: null, config: null })
        setSelectedSlot(targetSlot)
        return
      }
      const b = action.build
      const targetSlot = b.kind === 'armour'
        ? (selectedSlot === b.armourSlot ? selectedSlot : (b.armourSlot || selectedSlot))
        : (WEAPON_SLOTS.has(selectedSlot) ? selectedSlot : 'primary')
      setPickState({
        slotKey: targetSlot,
        itemUuid: b.item_uuid || b.weaponUuid,
        buildId: b.item_uuid ? b.id : null,
        config: { ...(b.config || {}), name: b.name },
      })
      setSelectedSlot(targetSlot)
    }
  }

  const handleSaveBuild = (name) => {
    if (!blueprint?.uuid) return
    createItemBuild({ kind: benchKind, itemUuid: blueprint.uuid, name, config: liveConfigRef.current })
      .then(() => buildsQ.refetch?.())
  }
  const handleDeleteBuild = (b) => deleteItemBuild(b.id).then(() => buildsQ.refetch?.())
  const handleLoadBuild = (b) => {
    if (b.item_uuid !== blueprint?.uuid) return
    setPickState({ slotKey: selectedSlot, itemUuid: b.item_uuid, buildId: b.id, config: { ...(b.config || {}), name: b.name } })
  }

  // Per-weapon-slot stats for the loadout summary footer — resolves each
  // slot's saved blueprint + config independently of whatever's on the bench.
  const weaponStats = useMemo(() => {
    return STAT_SLOT_KEYS.map((slotKey) => {
      const slot = currentLoadout.slots?.find((s) => s.slot_key === slotKey)
      if (!slot || !slot.item_uuid) return null
      const bp = weapons.find((w) => w.uuid === slot.item_uuid)
      if (!bp) return null
      const cfg = slot.config || {}
      const equippedAtts = Object.values(cfg.attachments || {})
        .map((uuid) => attachments.find((a) => a.uuid === uuid))
        .filter(Boolean)
      const m = combinedMultipliers(bp.slots, cfg.qualities || {}, equippedAtts)
      const stats = computeBenchStats(bp.base_stats, m)
      return {
        slot_key: slotKey,
        name: slot.item_name || bp.base_stats?.item_name || bp.name,
        damage: stats.damage,
        rpm: stats.rpm,
        dps: stats.dps,
        recoil: stats.recoil,
        isDesign: Boolean(slot.item_build_id),
        attachments: Object.keys(cfg.attachments || {}),
      }
    }).filter(Boolean)
  }, [currentLoadout, weapons, attachments])

  // Per-armour-slot stats for the loadout summary footer, plus the backpack's
  // display info: name and carrying capacity (storage_capacity, µSCU). Not
  // inventory_volume, which is the backpack's own size.
  const armourStats = useMemo(() => {
    const pieces = {}
    for (const slotKey of ARMOUR_STAT_SLOT_KEYS) {
      const slot = currentLoadout.slots?.find((s) => s.slot_key === slotKey)
      if (!slot?.item_uuid) continue
      const bp = armours.find((a) => a.uuid === slot.item_uuid)
      if (!bp) continue
      const adapter = getBenchAdapter('armour')
      pieces[slotKey] = {
        name: slot.item_name || bp.base_stats?.item_name || bp.name,
        stats: adapter.computeStats(bp, (slot.config?.qualities) || {}),
        isDesign: Boolean(slot.item_build_id),
      }
    }
    const backpackSlot = currentLoadout.slots?.find((s) => s.slot_key === 'backpack')
    const backpackBp = backpackSlot?.item_uuid ? armours.find((a) => a.uuid === backpackSlot.item_uuid) : null
    return { pieces, backpack: backpackBp ? { name: backpackBp.base_stats?.item_name || backpackBp.name, capacity: backpackBp.base_stats?.storage_capacity ?? null } : null }
  }, [currentLoadout, armours])

  const slotLabel = labelForSlotKey(selectedSlot)
  const blueprintOwned = Boolean(blueprint && ownership.owned.has(blueprint.uuid))

  // Ghost label for the DragOverlay — the name of whatever is being dragged.
  const dragLabel = activeDrag?.kind === 'weapon'
    ? (activeDrag.weapon?.base_stats?.item_name || activeDrag.weapon?.name)
    : activeDrag?.kind === 'armour' ? (activeDrag.armour?.base_stats?.item_name || activeDrag.armour?.name)
    : activeDrag?.kind === 'build' ? activeDrag.build?.name
    : activeDrag?.kind === 'attachment' ? activeDrag.attachment?.name
    : activeDrag?.kind === 'utility' ? activeDrag.item?.name
    : activeDrag?.kind === 'bench-combo' && blueprint
      ? `${blueprint.base_stats?.item_name || blueprint.name} (custom build)`
    : null

  const pageLoading = (!loadoutsQ.data && loadoutsQ.loading) || (!craftingQ.data && craftingQ.loading)
  const pageError = (!loadoutsQ.data && loadoutsQ.error) || (!craftingQ.data && craftingQ.error)
  if (pageError) {
    return (
      <ErrorState
        title="The loadout page didn't load"
        description="Your loadouts or the item list could not be fetched."
        onRetry={() => { loadoutsQ.refetch?.(); craftingQ.refetch?.() }}
      />
    )
  }
  if (pageLoading) return <LoadingState shape="grid" label="Loading your loadouts" />

  return (
    <DndContext sensors={sensors} collisionDetection={forgivingCollision}
      onDragStart={handleDragStart} onDragEnd={handleDragEnd} onDragCancel={handleDragCancel}>
      <div className="space-y-6">
        <LoadoutBar loadouts={loadouts} currentLoadoutId={currentLoadoutId} onSelect={setCurrentLoadoutId}
          onNew={handleNewLoadout} onDuplicate={handleDuplicate} duplicating={duplicating} newLoadoutError={newLoadoutError} />
        <SaveMessage flash={saveFlash} onDismiss={() => setSaveFlash(null)} />

        <div className="grid items-start gap-6 lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)]">
          <Panel id="fps-kit" title="Your kit" note={currentLoadout.name}>
            <MyLoadout loadout={currentLoadout} selectedSlot={selectedSlot} onSelectSlot={setSelectedSlot}
              activeDrag={activeDrag} dropCtx={dropCtx} capacity={capacity} />
          </Panel>

          <Panel
            id="fps-bench"
            title="Craft bench"
            note={`${slotLabel} slot`}
            panelRef={benchDrop.setNodeRef}
            data-testid="bench-droppable"
            data-drop={benchIsValidTarget ? 'valid' : undefined}
            className={benchIsValidTarget ? (benchDrop.isOver ? '!border-2 !border-accent bg-surface-raised' : '!border-2 border-dashed !border-accent') : ''}
          >
            {benchIsValidTarget && <p className="text-sm font-semibold text-accent">Drop here to load it on the bench</p>}
            {blueprintOwned && <p className="text-sm text-accent">You own this item</p>}
            {!(isWeaponSlot || isArmourSlot) ? (
              <p className="py-8 text-center text-base text-ink-muted" data-testid="slot-placeholder">
                {slotLabel} is equipped as it is. There is nothing to tune on the bench.
              </p>
            ) : blueprint ? (
              <>
                <ItemBench kind={benchKind} blueprint={blueprint} attachments={attachments}
                  initialConfig={initialConfig} onConfigChange={onConfigChange}
                  equipRequest={equipRequest} activeDrag={activeDrag} />
                <Button data-testid="set-to-loadout" onClick={handleSetToLoadout} disabled={saving} className="w-full">
                  Set to loadout, {slotLabel}
                </Button>
                <SavedBuilds items={buildsForBench} canSave={!!blueprint}
                  onSave={handleSaveBuild} onDelete={handleDeleteBuild} onLoad={handleLoadBuild} />
              </>
            ) : (
              <p className="py-8 text-center text-base text-ink-muted">
                {benchKind === 'armour' ? 'Select an armour piece from Item Source.' : 'No craftable weapons available.'}
              </p>
            )}
          </Panel>

          <Panel id="fps-source" title="Item source" note={`Items for ${slotLabel}`} className="lg:col-span-2 lg:max-h-[48rem] lg:overflow-y-auto xl:col-span-1">
            <ItemSource slotKey={selectedSlot} weapon={blueprint} weapons={weapons} attachments={attachments}
              builds={buildsForSource} utility={nonKnifeUtility} knives={knives} magazines={magazines}
              armours={armours} armourBuilds={armourBuildsForSource}
              ownership={ownership} onPick={handlePick} />
          </Panel>
        </div>

        <section aria-labelledby="fps-totals" className="space-y-4">
          <h2 id="fps-totals" className="text-lg font-semibold text-ink">Totals</h2>
          <LoadoutStats weaponStats={weaponStats} armourStats={armourStats} />
        </section>
      </div>
      {/* width/height max-content: the overlay wrapper otherwise takes the
          measured size of the dragged element (a screen-wide ghost). */}
      <DragOverlay dropAnimation={null} style={{ width: 'max-content', height: 'max-content' }}>
        {dragLabel ? (
          <div className="pointer-events-none max-w-72 truncate rounded-lg border-2 border-accent bg-surface-raised px-3 py-2 text-sm font-semibold text-ink">
            {dragLabel}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}
