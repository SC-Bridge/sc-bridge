// What the FPS loadout's item picker lists for a slot, and the numbers it
// shows (UX overhaul plan 27). Pure. The picker works like the ship part
// picker (pages/Loadout/pickerColumns.js): only what fits the chosen slot,
// a few key numbers per kind of item, sort, and filters.
import { isValidTarget, ARMOUR_SLOT_KEYS, WEAPON_SLOT_KEYS } from './dnd'
import { SLOT_FAMILY } from './portCapacity'
import { isCompatible, SLOT_LABEL as ATTACH_SLOT_LABEL } from './attachmentCompat'

// Fit ignores capacity: a slot the player can pick for is already open.
const ROOMY = { grenades: 99, mags: 99, pens: 99, utilGadget: 99, utilKnife: 99 }

const num = (v, digits = 0) => Number(v).toLocaleString(undefined, { maximumFractionDigits: digits })
const finite = (v) => v != null && v !== '' && Number.isFinite(Number(v))

// Armour resistances are stored as damage multipliers; the player reads how
// much damage the piece stops, (1 − v), as the item page does.
const stopped = (v) => (finite(v) ? 1 - Number(v) : null)
const percent = (v) => `${Math.round(v * 100)}%`
// A multiplier as a change: 1.05 → "+5%". 1 is no change and is left out.
const change = (v) => {
  const pct = Math.round((Number(v) - 1) * 100)
  return pct > 0 ? `+${pct}%` : `${pct}%`
}

const col = (key, label, read, format) => ({ key, label, read, format })

const COLUMNS = {
  weapon: [
    col('dps', 'DPS', (s) => s?.dps, (v) => num(v, 1)),
    col('damage', 'Alpha', (s) => s?.damage, (v) => num(v, 1)),
    col('rpm', 'Fire rate', (s) => s?.rounds_per_minute, (v) => `${num(v)} RPM`),
    col('range', 'Range', (s) => s?.effective_range, (v) => `${num(v)} m`),
  ],
  armour: [
    col('physical', 'Physical', (s) => stopped(s?.resist_physical), percent),
    col('energy', 'Energy', (s) => stopped(s?.resist_energy), percent),
    col('distortion', 'Distortion', (s) => stopped(s?.resist_distortion), percent),
    col('thermal', 'Thermal', (s) => stopped(s?.resist_thermal), percent),
  ],
  magazine: [col('rounds', 'Rounds', (s) => s?.magazine_capacity, (v) => num(v))],
  attachment: [
    col('zoom', 'Zoom', (s) => (Number(s?.zoom_scale) > 1 ? Number(s.zoom_scale) : null), (v) => `${num(v, 1)}x`),
    col('damage', 'Damage', (s) => (finite(s?.damage_multiplier) && Number(s.damage_multiplier) !== 1 ? Number(s.damage_multiplier) : null), change),
    col('rate', 'Fire rate', (s) => (finite(s?.fire_rate_multiplier) && Number(s.fire_rate_multiplier) !== 1 ? Number(s.fire_rate_multiplier) : null), change),
    col('recoil', 'Recoil', (s) => (finite(s?.recoil_strength) && Number(s.recoil_strength) !== 1 ? Number(s.recoil_strength) : null), change),
  ],
}

export function columnsFor(kind) {
  return COLUMNS[kind] || []
}

// One labelled value per column; columns with no usable value are left out.
function numbersFor(kind, stats) {
  return columnsFor(kind).flatMap((c) => {
    const v = c.read(stats)
    return finite(v) ? [{ key: c.key, label: c.label, value: Number(v), text: c.format(Number(v)) }] : []
  })
}

const NOUN = {
  primary: 'a weapon', secondary: 'a weapon', sidearm: 'a weapon',
  helmet: 'a helmet', core: 'core armour', arms: 'arm armour', legs: 'leg armour',
  backpack: 'a backpack', undersuit: 'an undersuit',
}
const FAMILY_NOUN = {
  grenades: 'a grenade', pens: 'a medical pen', mags: 'a magazine',
  utilGadget: 'a gadget', utilKnife: 'a knife or tool',
}

// "a weapon", "leg armour", "a magazine"
export function nounForSlot(slotKey) {
  return NOUN[slotKey] || FAMILY_NOUN[SLOT_FAMILY(slotKey).family] || 'an item'
}

// Which kind of item a slot takes, for the columns and filters.
export function slotKind(slotKey) {
  if (WEAPON_SLOT_KEYS.has(slotKey)) return 'weapon'
  if (ARMOUR_SLOT_KEYS.has(slotKey)) return 'armour'
  if (SLOT_FAMILY(slotKey).family === 'mags') return 'magazine'
  return SLOT_FAMILY(slotKey).family ? 'utility' : null
}

const friendly = (bp) => bp?.base_stats?.item_name || bp?.name
const UTIL_KIND = { medical: 'Medical', gadget: 'Gadget', throwable: 'Grenade', knife: 'Knife' }
const capital = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s)
// The game's weapon types, as a player says them; 'unknown' is left out.
const WEAPON_TYPE = { smg: 'SMG', lmg: 'LMG', unknown: null }
const weaponType = (t) => (t && t.toLowerCase() in WEAPON_TYPE ? WEAPON_TYPE[t.toLowerCase()] : capital(t))

function fits(payload, slotKey) {
  return isValidTarget(payload, { kind: 'loadout-slot', slotKey }, { capacity: ROOMY })
}

/**
 * Everything that fits a slot, as picker entries:
 * { key, payload (the drag payload), name, maker, facts[], numbers[], render,
 *   uuid (for owned/wishlist), design (a saved build), buildId }
 * designs are the player's saved builds; items is the catalogue.
 */
export function entriesForSlot(slotKey, {
  weapons = [], armours = [], builds = [], armourBuilds = [],
  utility = [], knives = [], magazines = [],
} = {}) {
  const kind = slotKind(slotKey)
  const designs = []
  const items = []
  if (kind === 'weapon') {
    const byUuid = new Map(weapons.map((w) => [w.uuid, w]))
    for (const b of builds) {
      const payload = { kind: 'build', build: b }
      if (!fits(payload, slotKey)) continue
      const bp = byUuid.get(b.item_uuid || b.weaponUuid)
      designs.push({
        key: `build-${b.id}`, payload, name: b.name, maker: null,
        facts: [b.weaponName ? `Your design of the ${b.weaponName}` : 'Your design', `Quality ${buildQuality(b.config)}`],
        numbers: numbersFor('weapon', bp?.base_stats), render: bp?.render || null,
        uuid: null, design: true, itemUuid: b.item_uuid || b.weaponUuid, buildId: b.item_uuid ? b.id : null,
      })
    }
    for (const w of weapons) {
      items.push({
        key: `weapon-${w.uuid}`, payload: { kind: 'weapon', weapon: w }, name: friendly(w),
        maker: w.manufacturer_name || null,
        facts: [weaponType(w.sub_type), w.base_stats?.damage_type].filter(Boolean),
        numbers: numbersFor('weapon', w.base_stats), render: w.render || null,
        uuid: w.uuid, itemUuid: w.uuid, damageType: w.base_stats?.damage_type || null,
      })
    }
  } else if (kind === 'armour') {
    for (const b of armourBuilds) {
      const payload = { kind: 'build', build: { ...b, kind: 'armour' } }
      if (!fits(payload, slotKey)) continue
      const bp = armours.find((a) => a.uuid === b.item_uuid)
      designs.push({
        key: `abuild-${b.id}`, payload, name: b.name, maker: null,
        facts: [b.itemName ? `Your design of the ${b.itemName}` : 'Your design', `Quality ${buildQuality(b.config)}`],
        numbers: numbersFor('armour', bp?.base_stats), render: bp?.render || null,
        uuid: null, design: true, itemUuid: b.item_uuid, buildId: b.id,
      })
    }
    for (const a of armours) {
      const payload = { kind: 'armour', armour: a }
      if (!fits(payload, slotKey)) continue
      const weight = capital(a.base_stats?.armour_weight)
      items.push({
        key: `armour-${a.uuid}`, payload, name: friendly(a), maker: a.manufacturer_name || null,
        facts: [weight ? `${weight} armour` : null].filter(Boolean),
        numbers: numbersFor('armour', a.base_stats), render: a.render || null,
        uuid: a.uuid, itemUuid: a.uuid, weight: weight || null,
      })
    }
  } else if (kind === 'magazine') {
    const weaponByClass = new Map(weapons.filter((w) => w.render_item_key).map((w) => [w.render_item_key, friendly(w)]))
    for (const m of magazines) {
      const fitsWeapon = m.fits_class ? weaponByClass.get(m.fits_class) || null : null
      items.push({
        key: `magazine-${m.uuid}`, payload: { kind: 'magazine', magazine: m }, name: m.name, maker: null,
        facts: fitsWeapon ? [`Fits the ${fitsWeapon}`] : [],
        numbers: numbersFor('magazine', m), render: null,
        uuid: m.uuid, itemUuid: m.uuid, fitsClass: m.fits_class || null,
      })
    }
  } else if (kind === 'utility') {
    for (const u of utility) {
      const payload = { kind: 'utility', item: u }
      if (!fits(payload, slotKey)) continue
      items.push({
        key: `utility-${u.uuid}`, payload, name: u.name, maker: u.manufacturer_name || null,
        facts: [UTIL_KIND[u.util_slot], u.rarity].filter(Boolean), numbers: [], render: null,
        uuid: u.uuid, itemUuid: u.uuid,
      })
    }
    for (const k of knives) {
      const payload = { kind: 'melee', item: k }
      if (!fits(payload, slotKey)) continue
      items.push({
        key: `knife-${k.uuid}`, payload, name: k.name, maker: k.manufacturer_name || null,
        facts: ['Knife'], numbers: [], render: null, uuid: k.uuid, itemUuid: k.uuid,
      })
    }
  }
  return { kind, designs, items }
}

// Attachments the weapon on the bench can take, as picker entries.
export function attachmentEntries(weapon, attachments = []) {
  if (!weapon) return []
  return attachments
    .filter((a) => a.slot && isCompatible(weapon, a))
    .map((a) => ({
      key: `attach-${a.uuid}`, payload: { kind: 'attachment', attachment: a }, name: a.name,
      maker: a.manufacturer_name || null, facts: [ATTACH_SLOT_LABEL[a.slot]].filter(Boolean),
      numbers: numbersFor('attachment', a), render: null, uuid: a.uuid, itemUuid: a.uuid,
    }))
}

// Average of a build's per-material qualities.
export function buildQuality(config) {
  const vals = Object.values(config?.qualities || {}).map(Number).filter((n) => Number.isFinite(n))
  if (!vals.length) return 500
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)
}

// 'key:dir'
export function defaultSort(kind) {
  const first = columnsFor(kind)[0]
  return first && kind !== 'attachment' ? `${first.key}:desc` : 'name:asc'
}

export function filterEntries(entries, { text = '', maker = '', damageType = '', weight = '', fitsClasses = null } = {}) {
  const needle = text.trim().toLowerCase()
  return entries.filter((e) => {
    if (needle && !e.name?.toLowerCase().includes(needle) && !e.maker?.toLowerCase().includes(needle)
      && !e.facts.some((f) => f.toLowerCase().includes(needle))) return false
    if (maker && e.maker !== maker) return false
    if (damageType && e.damageType !== damageType) return false
    if (weight && e.weight !== weight) return false
    if (fitsClasses && !fitsClasses.has(e.fitsClass)) return false
    return true
  })
}

export function sortEntries(entries, key, dir) {
  const sign = dir === 'asc' ? 1 : -1
  const value = (e) => (key === 'name' ? e.name : e.numbers.find((n) => n.key === key)?.value)
  return [...entries].sort((a, b) => {
    const va = value(a)
    const vb = value(b)
    if (va == null && vb == null) return (a.name || '').localeCompare(b.name || '')
    if (va == null) return 1
    if (vb == null) return -1
    if (typeof va === 'string') return sign * va.localeCompare(vb)
    return sign * (va - vb) || (a.name || '').localeCompare(b.name || '')
  })
}
