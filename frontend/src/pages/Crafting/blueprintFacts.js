// Crafting's blueprint list and detail rules, kept apart from the pages so
// they can be tested on their own (UX overhaul plan 24): categories, what the
// address asks for, which blueprints match, the numbers each one shows, what
// it needs and where that is mined.
import { deriveCategory, parseSize, shipComponentLabel } from './v2/blueprintCategory'
import { resolveStats } from './v2/statConfig'
import { computeBuildStats } from './v2/computeMaxStats'
import { SUBTYPE_LABELS, formatQuantity, humanizeLocationName, qualityBandProbabilities } from './craftingUtils'

export const CATEGORIES = [
  { id: 'fps_weapon', label: 'FPS weapons' },
  { id: 'fps_armour', label: 'Armour' },
  { id: 'fps_ammo', label: 'Ammo' },
  { id: 'ship_weapon', label: 'Ship weapons' },
  { id: 'ship_component', label: 'Ship components' },
]
const CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id))
// Names the categories had before ship blueprints were split out.
const OLD_CATEGORY = { weapons: 'fps_weapon', armour: 'fps_armour', ammo: 'fps_ammo' }

export function categoryLabel(id) {
  return CATEGORIES.find((c) => c.id === id)?.label ?? null
}

function knownCategory(value) {
  if (CATEGORY_IDS.has(value)) return value
  return OLD_CATEGORY[value] ?? null
}

// The address wins, then the category last used, then FPS weapons.
export function readCategory(param, stored) {
  return knownCategory(param) ?? knownCategory(stored) ?? 'fps_weapon'
}

export { deriveCategory as categoryOf }

// An ammo blueprint's base stats belong to the gun it fits, so the
// blueprint's own name is the one to show.
export function blueprintName(bp) {
  return bp?.name || bp?.base_stats?.item_name || 'Unnamed blueprint'
}

export function craftTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return null
  if (seconds < 60) return `${seconds} s`
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return s ? `${m} min ${s} s` : `${m} min`
}

const sentence = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s)

function words(value) {
  if (value == null || value === '') return null
  const v = String(value)
  if (SUBTYPE_LABELS[v]) return SUBTYPE_LABELS[v]
  return sentence(v.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2'))
}

function materialCount(bp) {
  const n = bp?.slots?.length ?? 0
  if (n === 0) return 'no materials listed'
  return n === 1 ? '1 material' : `${n} materials`
}

// What a blueprint makes and how many materials it takes, in one line.
export function blueprintSummary(bp) {
  const stats = bp?.base_stats || {}
  const parts = []
  switch (deriveCategory(bp)) {
    case 'fps_armour':
      parts.push(words(bp.sub_type), stats.armour_weight && words(stats.armour_weight).toLowerCase())
      break
    case 'fps_ammo':
      parts.push(stats.item_name ? `For the ${stats.item_name}` : words(bp.sub_type))
      break
    case 'ship_weapon': {
      const size = stats.ship_size ?? parseSize(bp)
      parts.push(size != null ? `Size ${size}` : null, stats.damage_type && stats.damage_type.toLowerCase())
      break
    }
    case 'ship_component': {
      const size = parseSize(bp)
      parts.push(sentence(shipComponentLabel(bp.type)), size != null ? `size ${size}` : null)
      break
    }
    default:
      parts.push(words(bp?.sub_type))
  }
  const named = parts.filter(Boolean)
  if (named.length === 0) return sentence(materialCount(bp))
  return [...named, materialCount(bp)].join(', ')
}

const fmt = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 1 })

const WEAPON_STATS = {
  dps: { label: 'DPS' },
  rpm: { label: 'Rounds a minute' },
  range: { label: 'Range', unit: 'm' },
}
const ARMOUR_STATS = [
  ['resist_physical', 'Physical'],
  ['resist_energy', 'Energy'],
  ['resist_stun', 'Stun'],
]

// Each number with a figure to compare by (higher is better).
function numberEntries(bp, override = null) {
  const stats = bp?.base_stats
  const out = []
  if (stats && bp.type === 'weapons') {
    for (const s of resolveStats(bp, override)) {
      const def = WEAPON_STATS[s.key]
      if (!def || s.base == null || !Number.isFinite(s.base)) continue
      const ranged = s.max != null && Number.isFinite(s.max) && s.max !== s.base
      out.push({ label: def.label, value: ranged ? `${fmt(s.base)}–${fmt(s.max)}` : fmt(s.base), unit: def.unit, n: s.base })
    }
  } else if (stats && bp.type === 'armour') {
    // The same reading as the item page: the stored figure is the share of
    // damage that gets through, so the resistance is what is left.
    for (const [key, label] of ARMOUR_STATS) {
      const v = stats[key]
      if (v == null || !Number.isFinite(v)) continue
      const pct = Math.round((1 - v) * 100)
      out.push({ label, value: String(pct), unit: '%', n: pct })
    }
  } else if (stats && bp.type === 'ammo') {
    if (Number.isFinite(stats.ammo_capacity)) out.push({ label: 'Rounds', value: fmt(stats.ammo_capacity), n: stats.ammo_capacity })
  }
  const time = craftTime(bp?.craft_time_seconds)
  if (time) out.push({ label: 'Craft time', value: time, n: -bp.craft_time_seconds })
  return out
}

export function blueprintNumbers(bp, override = null) {
  return numberEntries(bp, override).map(({ label, value, unit }) => (unit ? { label, value, unit } : { label, value }))
}

// ── The list ──────────────────────────────────────────────────────────

const SHOW = ['owned', 'wishlist', 'sim']

// Search, what to show and the sub-type filters (f_<axis>) in the address.
export function readListFilters(params) {
  const sub = {}
  for (const [k, v] of params.entries()) {
    if (k.startsWith('f_') && v) sub[k.slice(2)] = v
  }
  const show = params.get('state')
  return { q: params.get('q') || '', show: SHOW.includes(show) ? show : 'all', sub }
}

function axisLabel(axis, value) {
  if (/size/.test(axis.key)) return `Size ${value}`
  if (axis.key === 'ship_component_type') return sentence(shipComponentLabel(value))
  return words(value)
}

// One choice per value the category has, with its count, in the axis's own
// order and then by count.
export function subFilterOptions(list, axis) {
  const counts = new Map()
  for (const bp of list) {
    const v = axis.extract(bp)
    if (v == null || v === '') continue
    counts.set(String(v), (counts.get(String(v)) ?? 0) + 1)
  }
  const ordered = (axis.order || []).map(String).filter((k) => counts.has(k))
  const rest = [...counts.keys()].filter((k) => !ordered.includes(k)).sort((a, b) => counts.get(b) - counts.get(a))
  return [...ordered, ...rest].map((value) => ({ value, label: axisLabel(axis, value), count: counts.get(value) }))
}

function axesMatch(bp, axes, sub) {
  return axes.every((axis) => !sub[axis.key] || String(axis.extract(bp)) === sub[axis.key])
}

function searchMatch(q, ...fields) {
  if (!q) return true
  return fields.filter(Boolean).join(' ').toLowerCase().includes(q)
}

const byName = (a, b) => blueprintName(a).localeCompare(blueprintName(b))

// marks: { owned, wishlist, sim } sets of blueprint uuids.
export function matchBlueprints(list, category, f, axes, marks = {}) {
  const q = f.q.trim().toLowerCase()
  const has = (set, bp) => !!bp.uuid && !!set && set.has(bp.uuid)
  return (list || [])
    .filter((bp) => {
      if (deriveCategory(bp) !== category) return false
      if (f.show !== 'all' && !has(marks[f.show], bp)) return false
      if (!axesMatch(bp, axes, f.sub)) return false
      return searchMatch(q, blueprintName(bp), bp.base_stats?.item_name, bp.tag, bp.sub_type)
    })
    .sort(byName)
}

// Each saved build in the category as its own entry, with the figures at
// its own quality. A single config saved before named builds counts as one.
export function savedBuildEntries(items, byUuid, category, f, axes) {
  const q = f.q.trim().toLowerCase()
  const out = []
  for (const item of items || []) {
    const bp = byUuid.get(item.blueprint_uuid)
    if (!bp || deriveCategory(bp) !== category || !axesMatch(bp, axes, f.sub)) continue
    const builds = item.builds?.length
      ? item.builds
      : item.has_quality_config
        ? [{ id: `legacy-${item.blueprint_uuid}`, name: item.nickname || 'Saved build', quality_config: item.quality_config, legacy: true }]
        : []
    for (const build of builds) {
      if (!searchMatch(q, build.name, blueprintName(bp), bp.tag, bp.sub_type)) continue
      out.push({ key: `build-${build.id}`, bp, build, statsOverride: computeBuildStats(bp, build.quality_config) })
    }
  }
  return out
}

export function resourceLabel(name) {
  if (!name) return ''
  if (!name.includes('_')) return name
  const s = name.replace(/_/g, ' ')
  return s.charAt(0) + s.slice(1).toLowerCase()
}

function materialNames(bp) {
  const names = [...new Set((bp.slots || []).map((s) => resourceLabel(s.resource_name)).filter(Boolean))]
  return names.length ? names.join(', ') : null
}

// The same figures for each blueprint, side by side; best marks the one
// clearly ahead (null on a tie or when fewer than two have the figure).
export function compareRows(bps) {
  const entries = bps.map((bp) => numberEntries(bp))
  const labels = []
  for (const list of entries) for (const e of list) if (!labels.includes(e.label)) labels.push(e.label)
  labels.sort((a, b) => (a === 'Craft time') - (b === 'Craft time'))
  const rows = labels.map((label) => {
    const cells = entries.map((list) => list.find((e) => e.label === label) ?? null)
    const values = cells.map((c) => (c ? (c.unit ? `${c.value} ${c.unit}` : c.value) : null))
    const nums = cells.map((c) => (c ? c.n : null))
    const known = nums.filter((n) => n != null)
    let best = null
    if (known.length >= 2) {
      const top = Math.max(...known)
      if (known.filter((n) => n === top).length === 1) best = nums.indexOf(top)
    }
    return { key: label, label, values, best }
  })
  rows.push({ key: 'Materials', label: 'Materials', values: bps.map(materialNames), best: null })
  return rows
}

// ── What it needs ─────────────────────────────────────────────────────

// Mining spells some names differently from crafting.
const ELEMENT_ALIAS = { aluminium: 'aluminum', sileron: 'stileron', quantainium: 'quantanium' }

function resourceKey(name) {
  return String(name || '').toLowerCase().replace(/\(.*?\)/g, '').trim().replace(/[\s_]+/g, '_')
}

// Mining element class names ("iron_ore", "minableelement_fps_hadanite")
// keyed the way a crafting material is named.
export function elementIndex(elements) {
  const idx = new Map()
  for (const e of elements || []) {
    if (!e?.class_name) continue
    const base = e.class_name.replace(/^minableelement_(fps|groundvehicle)_/, '').replace(/_(ore|raw)$/, '')
    const key = ELEMENT_ALIAS[base] ?? base
    if (!idx.has(key)) idx.set(key, e.id)
  }
  return idx
}

function listInWords(items) {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

function affects(slot) {
  const names = [...new Set((slot.modifiers || []).map((m) => m.name).filter(Boolean).map((n) => n.toLowerCase()))]
  return names.length ? `Affects ${listInWords(names)}` : null
}

export function materialRows(slots, idx) {
  return (slots || []).map((slot, i) => {
    const id = idx?.get(resourceKey(slot.resource_name))
    const amount = slot.quantity == null || !Number.isFinite(slot.quantity)
      ? null
      : slot.slot_type === 'item' ? fmt(slot.quantity) : formatQuantity(slot.quantity)
    const detail = [
      slot.name?.replace(/:\s*$/, ''),
      slot.min_quality > 1 ? `Quality ${slot.min_quality} or better` : null,
      affects(slot),
    ].filter(Boolean).join('. ')
    return {
      key: `${i}:${slot.name}`,
      label: resourceLabel(slot.resource_name) || 'Unknown material',
      detail: detail || undefined,
      value: amount ?? undefined,
      to: id != null ? `/mining/element/${id}` : undefined,
    }
  })
}

function locationIds(miningLocations) {
  return new Map((miningLocations || []).map((l) => [l.name, l.id]))
}

function placeLink(ids, name) {
  const id = ids.get(name)
  return id != null ? `/mining/location/${id}` : undefined
}

function topBandChance(quality) {
  const bands = qualityBandProbabilities(quality)
  return bands ? bands[bands.length - 1].probability : -1
}

function placeDetail(loc) {
  const rock = loc.rock_tier === 'Ground' ? 'ground deposit' : loc.rock_tier ? `${loc.rock_tier.toLowerCase()} rock` : null
  const q = loc.quality
  const quality = q && Number.isFinite(q.min_quality) && Number.isFinite(q.max_quality)
    ? `quality ${fmt(q.min_quality)} to ${fmt(q.max_quality)}`
    : null
  return [loc.system, rock, quality].filter(Boolean).join(', ') || undefined
}

// Places to mine one material, once each, the best chance of top quality first.
export function placeRows(locations, miningLocations) {
  const ids = locationIds(miningLocations)
  const best = new Map()
  for (const loc of locations || []) {
    if (!loc?.location) continue
    const score = topBandChance(loc.quality)
    const seen = best.get(loc.location)
    if (!seen || score > seen.score) best.set(loc.location, { loc, score })
  }
  return [...best.values()]
    .map(({ loc, score }) => ({ score, row: { key: loc.location, label: humanizeLocationName(loc.location), to: placeLink(ids, loc.location), detail: placeDetail(loc) } }))
    .sort((a, b) => b.score - a.score || a.row.label.localeCompare(b.row.label))
    .map((x) => x.row)
}

// Places that have more than one of the blueprint's materials, most first.
export function sharedPlaceRows(slots, resourceLocations, miningLocations) {
  const names = [...new Set((slots || []).map((s) => s.resource_name).filter(Boolean))]
  if (names.length < 2) return []
  const ids = locationIds(miningLocations)
  const at = new Map()
  for (const name of names) {
    for (const loc of resourceLocations?.[name] || []) {
      if (!loc?.location) continue
      if (!at.has(loc.location)) at.set(loc.location, new Set())
      at.get(loc.location).add(name)
    }
  }
  return [...at.entries()]
    .filter(([, found]) => found.size >= 2)
    .map(([place, found]) => ({
      key: place,
      label: humanizeLocationName(place),
      to: placeLink(ids, place),
      detail: listInWords(names.filter((n) => found.has(n)).map(resourceLabel)),
      value: `${found.size} of ${names.length}`,
      count: found.size,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .map(({ count, ...row }) => row)
}

// ── How to get it ─────────────────────────────────────────────────────

export function acquisitionRows(bp) {
  const seen = new Set()
  const out = []
  for (const a of bp?.acquisition || []) {
    if (!a?.generator_key || seen.has(a.generator_key)) continue
    seen.add(a.generator_key)
    out.push({ key: a.generator_key, label: a.display_name || a.generator_key, to: `/missions/${a.generator_key}`, detail: a.mission_type || undefined })
  }
  return out
}
