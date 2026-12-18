// What the item detail page shows, kept apart from the page so it can be
// tested on its own (UX overhaul plan 22): the key numbers, the stats grouped
// under headings, and every place, shop, NPC, mission and blueprint as a row
// that links to its own page. A figure the data lacks is left out, never
// shown as a dash, "N/A" or "NaN".
import { RESISTANCE_KEYS, effectiveCategory, formatMicroScu } from '../../lib/lootDisplay'
import { friendlyLocation, friendlyFaction } from '../../lib/lootLocations'
import { formatActorName } from '../../lib/npcNames'
import { formatStaleness } from './lootHelpers'

function num(v) {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

function fmt(v, places = 2) {
  const n = num(v)
  if (n === null) return null
  if (Math.abs(n) >= 1000) return Math.round(n).toLocaleString('en-US')
  return String(Number(n.toFixed(places)))
}

// A resistance figure is the share of damage that gets through, so the
// resistance a player reads is the rest of it.
function resistance(v) {
  const n = num(v)
  return n === null ? null : `${Math.round((1 - n) * 100)}%`
}

const text = (v) => (v === null || v === undefined || v === '' ? null : String(v))

export const RESIST_NAMES = {
  resist_physical: 'Physical', resist_energy: 'Energy', resist_distortion: 'Distortion',
  resist_thermal: 'Thermal', resist_biochemical: 'Biochemical', resist_stun: 'Stun',
}

const kn = (label, value, unit) => (value === null ? null : unit ? { label, value, unit } : { label, value })

const COMPONENT_NUMBER = {
  PowerPlant: ['Power output', 'power_output'],
  Cooler: ['Cooling rate', 'cooling_rate'],
  Shield: ['Shield HP', 'shield_hp'],
  QuantumDrive: ['Quantum speed', 'quantum_speed'],
}

// The stats each category leads with, as [label, key, unit?]. Armour leads
// with its six resistances instead.
function numberKeys(category, det) {
  switch (category) {
    case 'weapon':
      return [['DPS', 'dps'], ['Damage', 'damage'], ['Fire rate', 'rounds_per_minute', 'rpm'], ['Range', 'effective_range', 'm']]
    case 'ship_weapon':
      return [['DPS', 'dps'], ['Size', 'size'], ['Grade', 'grade']]
    case 'ship_component': {
      const extra = COMPONENT_NUMBER[det.type]
      return [['Size', 'size'], ['Grade', 'grade'], ...(extra ? [extra] : [])]
    }
    case 'missile':
      return [['Damage', 'damage'], ['Lock time', 'lock_time', 's'], ['Size', 'size']]
    case 'melee':
      return [['Damage', 'damage'], ['Heavy damage', 'heavy_damage']]
    case 'consumable':
      return [['Heal', 'heal_amount']]
    case 'utility':
      return [['Heal', 'heal_amount'], ['Blast radius', 'blast_radius', 'm']]
    case 'attachment':
      return [['Zoom', 'zoom_scale', 'x']]
    case 'carryable':
      return [['Mass', 'mass', 'kg']]
    default:
      return []
  }
}

const isArmour = (item) => effectiveCategory(item) === 'armour'

export function detailNumbers(item, det = {}) {
  if (isArmour(item)) {
    return RESISTANCE_KEYS.map((k) => kn(RESIST_NAMES[k], resistance(det[k]))).filter(Boolean)
  }
  const category = effectiveCategory(item)
  if (category === 'clothing') return [kn('Storage', formatMicroScu(det.storage_capacity))].filter(Boolean)
  return numberKeys(category, det)
    .map(([label, key, unit]) => kn(label, key === 'grade' ? text(det[key]) : fmt(det[key], 1), unit))
    .filter(Boolean)
}

// Stat labels in sentence case. A key missing here is not shown.
const LABELS = {
  damage_type: 'Damage type', fire_modes: 'Fire modes', projectile_speed: 'Projectile speed',
  ammo_capacity: 'Ammo capacity', ammo_container_size: 'Ammo pool', damage_per_shot: 'Damage per shot',
  heat_per_shot: 'Heat per shot', dps: 'DPS', damage: 'Damage', rounds_per_minute: 'Fire rate',
  effective_range: 'Range', heavy_damage: 'Heavy damage', attack_types: 'Attack types',
  can_block: 'Can block', can_takedown: 'Can take down',
  caliber: 'Calibre', damage_per_round: 'Damage per round', magazine_capacity: 'Capacity',
  shield_hp: 'Shield HP', shield_regen: 'Shield regen', regen_delay: 'Regen delay', downed_regen_delay: 'Downed regen delay',
  atmosphere_capacity: 'Works in vacuum',
  ir_emission: 'IR emission', em_emission: 'EM emission', em_signature: 'EM signature',
  zoom_scale: 'Zoom', second_zoom_scale: 'Second zoom', zoom_factor: 'Zoom',
  damage_multiplier: 'Damage', sound_radius_multiplier: 'Sound radius',
  mass: 'Mass', interaction_type: 'Interaction', value: 'Value',
  heal_amount: 'Heal', effect_duration: 'Duration', consumable_type: 'Consumable type',
  blast_radius: 'Blast radius', fuse_time: 'Fuse time', device_type: 'Device type',
  storage_capacity: 'Storage', temperature_range_min: 'Lowest temperature', temperature_range_max: 'Highest temperature',
  power_output: 'Power output', overpower_performance: 'Overpower performance', overclock_performance: 'Overclock performance',
  cooling_rate: 'Cooling rate', max_temperature: 'Highest temperature', overheat_temperature: 'Overheat temperature',
  quantum_speed: 'Quantum speed', quantum_range: 'Quantum range', fuel_rate: 'Fuel rate',
  spool_time: 'Spool time', cooldown_time: 'Cooldown', calibration_rate: 'Calibration rate', engage_speed: 'Engage speed',
  stage1_accel: 'Stage 1 acceleration', stage2_accel: 'Stage 2 acceleration',
  hp: 'HP', base_heat_generation: 'Heat generation', distortion_max: 'Distortion limit',
  rotation_speed: 'Rotation speed', gimbal_type: 'Gimbal', min_pitch: 'Lowest pitch', max_pitch: 'Highest pitch',
  min_yaw: 'Lowest yaw', max_yaw: 'Highest yaw',
  thrust_force: 'Thrust', fuel_burn_rate: 'Fuel burn rate',
  radar_range: 'Radar range', radar_angle: 'Radar angle', qed_range: 'QED range', qed_strength: 'QED strength',
  missile_type: 'Missile type', tracking_signal: 'Tracking', lock_time: 'Lock time', lock_range: 'Lock range',
  speed: 'Speed', ammo_count: 'Ammo',
  hydrogen_flow_rate: 'Hydrogen flow', quantum_flow_rate: 'Quantum flow', max_integrity: 'Integrity',
  item_port_count: 'Attachment slots',
  ...Object.fromEntries(Object.entries(RESIST_NAMES).map(([k, v]) => [k, `${v} resistance`])),
}

// Headings, in page order. A stat in none of them goes under Other.
const GROUPS = [
  ['Combat', ['dps', 'damage', 'damage_per_shot', 'damage_type', 'rounds_per_minute', 'fire_modes', 'projectile_speed',
    'effective_range', 'ammo_capacity', 'ammo_container_size', 'heat_per_shot', 'heavy_damage', 'attack_types',
    'can_block', 'can_takedown', 'caliber', 'damage_per_round', 'magazine_capacity']],
  ['Defence', ['shield_hp', 'shield_regen', 'regen_delay', 'downed_regen_delay', ...RESISTANCE_KEYS, 'atmosphere_capacity']],
  ['Performance', ['power_output', 'overpower_performance', 'overclock_performance', 'cooling_rate', 'max_temperature',
    'overheat_temperature', 'quantum_speed', 'quantum_range', 'fuel_rate', 'spool_time', 'cooldown_time',
    'calibration_rate', 'engage_speed', 'stage1_accel', 'stage2_accel', 'thrust_force', 'fuel_burn_rate']],
  ['Signature', ['ir_emission', 'em_emission', 'em_signature', 'radar_range', 'radar_angle', 'qed_range', 'qed_strength']],
  ['Turret', ['rotation_speed', 'gimbal_type', 'min_pitch', 'max_pitch', 'min_yaw', 'max_yaw']],
  ['Optics', ['zoom_scale', 'second_zoom_scale', 'zoom_factor', 'damage_multiplier', 'sound_radius_multiplier']],
  ['Missile', ['missile_type', 'tracking_signal', 'lock_time', 'lock_range', 'speed', 'blast_radius', 'ammo_count']],
  ['Refuelling', ['hydrogen_flow_rate', 'quantum_flow_rate', 'max_integrity']],
  ['Properties', ['storage_capacity', 'temperature_range_min', 'temperature_range_max', 'heal_amount', 'effect_duration',
    'consumable_type', 'fuse_time', 'device_type', 'mass', 'interaction_type', 'value', 'hp', 'base_heat_generation', 'distortion_max']],
]
const GROUP_OF = new Map(GROUPS.flatMap(([title, keys]) => keys.map((k) => [k, title])))
const ORDER = new Map(GROUPS.flatMap(([, keys]) => keys).map((k, i) => [k, i]))

// Shown elsewhere (title, badges, magazine link, description) or not useful to
// a player.
const HIDDEN = new Set([
  'name', 'type', 'sub_type', 'slot', 'size', 'grade', 'description', 'id', 'burst_count',
  'magazine_name', 'magazine_size', 'magazine_loot_uuid', 'power_draw', 'thermal_output', 'effects',
  'overclock_threshold_min', 'overclock_threshold_max',
])

const KEY_FOR_NUMBER = {
  Physical: 'resist_physical', Energy: 'resist_energy', Distortion: 'resist_distortion',
  Thermal: 'resist_thermal', Biochemical: 'resist_biochemical', Stun: 'resist_stun', Storage: 'storage_capacity',
}

function fireModes(v, burst) {
  const modes = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter(Boolean) : []
  if (modes.length === 0) return null
  return modes.map((m) => (m === 'Burst' && burst ? `${burst}-round burst` : m)).join(', ')
}

function statValue(key, v, det) {
  if (v === null || v === undefined || v === '') return null
  if (key === 'fire_modes') return fireModes(v, det.burst_count)
  if (RESISTANCE_KEYS.includes(key)) return resistance(v)
  if (key === 'damage_multiplier' || key === 'sound_radius_multiplier') {
    const n = num(v)
    return n === null ? null : `${Math.round(n * 100)}% of base`
  }
  if (key === 'zoom_scale' || key === 'second_zoom_scale' || key === 'zoom_factor') {
    const n = num(v)
    return n === null || n <= 0 ? null : `${fmt(n)}x`
  }
  if (key === 'atmosphere_capacity') return num(v) === null ? null : num(v) > 0 ? 'Yes' : 'No'
  if (key === 'can_block' || key === 'can_takedown') return v ? 'Yes' : 'No'
  if (key === 'storage_capacity') return formatMicroScu(v)
  if (key === 'blast_radius') return fmt(v) === null ? null : `${fmt(v)} m`
  if (Array.isArray(v)) return v.length ? v.join(', ') : null
  if (typeof v === 'number') return fmt(v)
  return String(v)
}

export function statGroups(item, det = {}) {
  const shown = new Set()
  const category = effectiveCategory(item)
  for (const { label } of detailNumbers(item, det)) {
    shown.add(KEY_FOR_NUMBER[label] ?? null)
  }
  for (const [, key] of numberKeys(category, det)) shown.add(key)
  const grouped = new Map()
  const entries = Object.keys(det)
    .filter((k) => !HIDDEN.has(k) && !shown.has(k) && LABELS[k])
    .sort((a, b) => (ORDER.get(a) ?? 1e6) - (ORDER.get(b) ?? 1e6) || a.localeCompare(b))
  for (const key of entries) {
    const value = statValue(key, det[key], det)
    if (value === null) continue
    const title = GROUP_OF.get(key) ?? 'Other'
    if (!grouped.has(title)) grouped.set(title, [])
    grouped.get(title).push({ label: LABELS[key], value })
  }
  const order = [...GROUPS.map(([t]) => t), 'Other']
  return order.filter((t) => grouped.has(t)).map((title) => ({ title, items: grouped.get(title) }))
}

// Consumable effects. Mask effects carry no strength: they are simply on.
const EFFECT_NAMES = {
  BloodDrugLevel: 'Drug level', BodyRadiation: 'Radiation', RadiationAntidote: 'Radiation antidote',
  DrugDurationMultiplier: 'Drug duration', OverdoseRevival: 'Overdose revival', OverdoseRevivalBDLDecay: 'Overdose drug decay',
  ADSEnterMask: 'Aim speed', ImpactResistanceKnockdownMask: 'Knockdown resistance', ImpactResistanceStaggerMask: 'Stagger resistance',
  ImpactResistanceTwitchMask: 'Twitch resistance', ImpactResistanceFlinchMask: 'Flinch resistance', TraversalLockProneMask: 'Prone lock',
}

function effectName(key) {
  if (EFFECT_NAMES[key]) return EFFECT_NAMES[key]
  const words = key.replace(/Mask$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function effectRows(effects) {
  return (Array.isArray(effects) ? effects : []).map((e) => {
    const strength = fmt(e.magnitude)
    const seconds = fmt(e.duration_seconds)
    const value = strength && seconds ? `${strength} for ${seconds} s` : strength ?? (seconds ? `${seconds} s` : 'Active')
    return { label: effectName(e.effect_key), value }
  })
}

// A chance per container, without rounding a small one to nothing.
function chance(p) {
  const n = num(p)
  if (n === null) return null
  const pct = n * 100
  if (pct >= 1) return `${Math.round(pct)}%`
  return `${Number(pct.toPrecision(1))}%`
}

// One row per place: its best chance and the containers it is found in.
export function placeRows(containers) {
  const byPlace = new Map()
  for (const c of containers || []) {
    const key = c.location_key
    if (!key) continue
    const p = num(c.per_container ?? c.probability)
    const place = byPlace.get(key) ?? { key, best: null, types: new Set() }
    if (p !== null && (place.best === null || p > place.best)) place.best = p
    if (c.container_type) place.types.add(c.container_type)
    byPlace.set(key, place)
  }
  return [...byPlace.values()]
    .sort((a, b) => (b.best ?? -1) - (a.best ?? -1) || a.key.localeCompare(b.key))
    .map(({ key, best, types }) => ({
      key,
      label: friendlyLocation(key),
      to: `/poi/${encodeURIComponent(key)}`,
      value: chance(best),
      detail: types.size === 1 ? [...types][0] : types.size > 1 ? `${types.size} kinds of container` : null,
    }))
}

const FACTION_CODE = /^[a-z0-9]+(_[a-z0-9]+)*$/
const sentenceCase = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : null)

export function npcRows(npcs) {
  const seen = new Set()
  const rows = []
  for (const n of npcs || []) {
    // Raw drop rows can carry the faction "unknown" and an id for a place;
    // neither names anything a player knows, so the row goes without them.
    // Their faction is otherwise the faction's code ("criminal_gang").
    const known = n.faction && n.faction.toLowerCase() !== 'unknown'
    const code = n.faction_code || (known && FACTION_CODE.test(n.faction) ? n.faction : null)
    const faction = sentenceCase(known ? friendlyFaction(n.faction) : code ? friendlyFaction(code) : null)
    if (!n.actor && !faction) continue
    const key = n.actor || `faction:${code || faction}`
    if (seen.has(key)) continue
    seen.add(key)
    const query = code ? `faction=${encodeURIComponent(code)}${n.actor ? `&loadout=${encodeURIComponent(n.actor)}` : ''}` : null
    rows.push({
      key,
      label: n.actor ? formatActorName(n.actor) : faction,
      to: query ? `/npc-loadouts?${query}` : undefined,
      detail: n.actor ? faction : null,
    })
  }
  return rows
}

const PRICE_SOURCES = { uex: 'from UEX', 'sc-companion': 'from SC-Companion', user: 'reported by players' }

function age(unixSec, nowSec) {
  const short = formatStaleness(unixSec, nowSec)
  if (!short) return null
  const n = parseInt(short.replace('<', ''), 10)
  const unit = { d: 'day', h: 'hour', m: 'minute' }[short.slice(-1)]
  if (short.startsWith('<')) return 'just now'
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`
}

const aUEC = (v) => (num(v) && num(v) > 0 ? `${Math.round(num(v)).toLocaleString('en-US')} aUEC` : null)

export function shopRows(shops, nowSec = Math.floor(Date.now() / 1000)) {
  return [...(shops || [])]
    .sort((a, b) => (a.location_label || '').localeCompare(b.location_label || '') || (a.shop_name || '').localeCompare(b.shop_name || ''))
    .map((s, i) => {
      const buy = aUEC(s.buy_price)
      const sell = aUEC(s.sell_price)
      const source = PRICE_SOURCES[s.price_source]
      const when = s.price_source === 'uex' ? age(s.uex_date_modified, nowSec) : null
      const provenance = source ? `price ${source}${when ? ` ${when}` : ''}` : null
      return {
        key: `${s.shop_slug || s.shop_name}-${i}`,
        label: s.shop_name || s.shop_slug,
        to: s.shop_slug ? `/poi/shop/${encodeURIComponent(s.shop_slug)}` : undefined,
        value: buy ?? (sell ? `Sells for ${sell}` : null),
        detail: [s.location_label, provenance].filter(Boolean).join(', ') || null,
      }
    })
}

export function missionRows(contracts) {
  const seen = new Set()
  return (contracts || []).flatMap((c) => {
    const giver = c.contract_name || c.guild || c.contract
    if (!giver || seen.has(giver)) return []
    seen.add(giver)
    return [{ key: giver, label: c.guild || giver, to: `/missions?view=all&guild=${encodeURIComponent(giver)}` }]
  })
}

function duration(seconds) {
  const s = num(seconds)
  if (s === null || s <= 0) return null
  const m = Math.floor(s / 60)
  const r = Math.round(s % 60)
  if (m === 0) return `${r} s`
  return r ? `${m} min ${r} s` : `${m} min`
}

export function blueprintRows(blueprints, itemName) {
  return (blueprints || []).map((b) => {
    const row = { key: String(b.id), label: `${itemName} blueprint`, to: `/crafting/${b.id}` }
    const time = duration(b.craft_time_seconds)
    return time ? { ...row, value: time } : row
  })
}

// Item descriptions are stored with escaped line breaks and, for some, UTF-8
// read as Latin-1 ("Â°C"); this undoes both.
export function describe(raw) {
  if (!raw || typeof raw !== 'string') return null
  const lines = raw.replace(/\\n/g, '\n')
  try {
    return decodeURIComponent(lines.replace(/[\x80-\xFF]/g, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()}`))
  } catch {
    return lines
  }
}
