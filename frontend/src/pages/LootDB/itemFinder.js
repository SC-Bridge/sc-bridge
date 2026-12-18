// The Item Finder list's rules, kept apart from the page so they can be
// tested on their own (UX overhaul plan 21): what the address asks for, which
// items match, their order, and the numbers each tile shows.
import {
  CATEGORY_ORDER, RARITY_ORDER, effectiveCategory, humanizeRawDisplayName, formatMicroScu,
} from '../../lib/lootDisplay'
import { extractSetName, matchesShowFilter, SOURCE_DEFS } from './lootHelpers'
import { FILTER_DIMENSIONS } from './filterDimensions'

// Category names for the strip and headings, plural and in sentence case.
export const CATEGORY_NAMES = {
  weapon: 'Weapons',
  melee: 'Melee',
  armour: 'Armour',
  clothing: 'Clothing',
  attachment: 'Attachments',
  consumable: 'Consumables',
  harvestable: 'Harvestables',
  carryable: 'Carryables',
  prop: 'Props',
  utility: 'Utility',
  ship_weapon: 'Ship weapons',
  ship_component: 'Ship components',
  missile: 'Missiles',
  unknown: 'Other',
}

// One item's category in the singular, for a tile's summary line.
export const CATEGORY_ONE = {
  weapon: 'Weapon', melee: 'Melee', armour: 'Armour', clothing: 'Clothing', attachment: 'Attachment',
  consumable: 'Consumable', harvestable: 'Harvestable', carryable: 'Carryable', prop: 'Prop',
  utility: 'Utility', ship_weapon: 'Ship weapon', ship_component: 'Ship component', missile: 'Missile', unknown: 'Other',
}

export const SHOW_OPTIONS = [
  { value: 'all', label: 'All items' },
  { value: 'collected', label: 'Collected' },
  { value: 'uncollected', label: 'Not collected' },
  { value: 'wishlisted', label: 'On your wishlist' },
  { value: 'crafted', label: 'Crafted' },
  { value: 'builds', label: 'Your builds' },
]

export const SOURCE_OPTIONS = SOURCE_DEFS.map(({ key, label }) => ({ value: key, label }))

// The most items Compare holds at once, all from one category.
export const MAX_COMPARE = 3

const list = (params, key) => (params.get(key) || '').split(',').filter(Boolean)

export function dimensionsFor(category) {
  return FILTER_DIMENSIONS[category] || []
}

// Everything the address asks for. Older links used cat= for the category,
// view=list for rows and comma lists for several values; all still work.
export function readFilters(params) {
  const category = params.get('category') || params.get('cat') || 'all'
  const dims = {}
  for (const dim of dimensionsFor(category)) {
    dims[dim.key] = { inc: list(params, `f_${dim.key}`), exc: list(params, `fx_${dim.key}`) }
  }
  return {
    q: params.get('q') || '',
    category,
    brand: params.get('brand') || null,
    set: params.get('set') || null,
    rarities: list(params, 'rarities'),
    sources: list(params, 'sources'),
    show: params.get('show') || 'all',
    sort: params.get('sort') || 'name',
    view: params.get('view') === 'list' ? 'rows' : 'tiles',
    page: Math.max(1, parseInt(params.get('page') || '1', 10) || 1),
    dims,
  }
}

// How many filters are set. The category strip and search are not counted:
// both stay in view at every width.
export function activeFilterCount(f) {
  let n = 0
  if (f.brand) n++
  if (f.set) n++
  if (f.rarities.length) n++
  if (f.sources.length) n++
  if (f.show !== 'all') n++
  for (const d of Object.values(f.dims)) if (d.inc.length || d.exc.length) n++
  return n
}

export function hasAnyFilter(f) {
  return f.category !== 'all' || f.q.trim() !== '' || activeFilterCount(f) > 0
}

function dimValues(item, dim) {
  const raw = item[dim.field]
  if (raw == null) return []
  if (dim.multiValue && typeof raw === 'string') return raw.split(',').map((s) => s.trim())
  return [String(raw)]
}

function matchesSearch(haystack, q) {
  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean)
  return tokens.every((t) => haystack.includes(t))
}

// Items matching the filters. ctx: { collected, wishlistIds, craftedMap }
// for the Show filter, buildNames (uuid -> saved build names) for search.
export function filterItems(items, f, ctx = {}) {
  const rarities = new Set(f.rarities)
  const sources = new Set(f.sources)
  return (items || []).filter((i) => {
    if (f.category !== 'all' && effectiveCategory(i) !== f.category) return false
    if (f.brand && i.manufacturer_name !== f.brand) return false
    if (f.set && extractSetName(i.name, i.manufacturer_name) !== f.set) return false
    if (rarities.size && !rarities.has(i.rarity || 'Common')) return false
    if (sources.size && ![...sources].some((s) => i[`has_${s}`])) return false
    for (const dim of dimensionsFor(f.category)) {
      const { inc = [], exc = [] } = f.dims[dim.key] || {}
      if (!inc.length && !exc.length) continue
      const vals = dimValues(i, dim)
      if (exc.length && vals.some((v) => exc.includes(v))) return false
      if (inc.length && !vals.some((v) => inc.includes(v))) return false
    }
    if (f.show !== 'all' && f.show !== 'builds' && ctx.collected) {
      if (!matchesShowFilter(i, f.show, ctx)) return false
    }
    if (f.q.trim()) {
      const hay = [i.name, i.type, i.sub_type, i.manufacturer_name, ctx.buildNames?.[i.uuid]].filter(Boolean).join(' ').toLowerCase()
      if (!matchesSearch(hay, f.q)) return false
    }
    return true
  })
}

// A player's saved builds that match the filters; Show and sub-type filters
// do not apply to a build.
export function filterBuilds(builds, f) {
  const rarities = new Set(f.rarities)
  return (builds || []).filter((i) => {
    if (f.category !== 'all' && effectiveCategory(i) !== f.category) return false
    if (f.brand && i.manufacturer_name !== f.brand) return false
    if (rarities.size && !rarities.has(i.rarity || 'Common')) return false
    if (f.q.trim()) {
      const hay = [i._build.name, i._build.baseName, i.type, i.sub_type, i.manufacturer_name].filter(Boolean).join(' ').toLowerCase()
      if (!matchesSearch(hay, f.q)) return false
    }
    return true
  })
}

const RARITY_RANK = { Legendary: 0, Epic: 1, Rare: 2, Uncommon: 3, Common: 4 }

// Lower is more resistant: the stored value is the damage that gets through.
function meanResist(i) {
  const vals = [i.resist_physical, i.resist_energy, i.resist_distortion].filter((v) => Number.isFinite(v))
  return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : Infinity
}

const SORT_KEYS = {
  rarity: (a, b) => (RARITY_RANK[a.rarity] ?? 5) - (RARITY_RANK[b.rarity] ?? 5),
  category: (a, b) => effectiveCategory(a).localeCompare(effectiveCategory(b)),
  brand: (a, b) => (a.manufacturer_name || '').localeCompare(b.manufacturer_name || ''),
  dps: (a, b) => (b.dps || 0) - (a.dps || 0),
  range: (a, b) => (b.effective_range || 0) - (a.effective_range || 0),
  rpm: (a, b) => (b.rounds_per_minute || 0) - (a.rounds_per_minute || 0),
  resist: (a, b) => meanResist(a) - meanResist(b),
}

export function sortItems(items, sort) {
  const by = SORT_KEYS[sort]
  return [...items].sort((a, b) => (by ? by(a, b) : 0) || a.name.localeCompare(b.name))
}

export function sortOptions(category) {
  const options = [
    { value: 'name', label: 'Name' },
    { value: 'rarity', label: 'Rarity' },
    { value: 'category', label: 'Category' },
    { value: 'brand', label: 'Maker' },
  ]
  if (category === 'weapon' || category === 'ship_weapon') {
    options.push({ value: 'dps', label: 'DPS' }, { value: 'range', label: 'Range' }, { value: 'rpm', label: 'Fire rate' })
  }
  if (category === 'armour') options.push({ value: 'resist', label: 'Resistance' })
  return options
}

// Categories present in the data, in the site's order, with their counts.
export function categoryCounts(items) {
  const counts = {}
  for (const i of items || []) {
    const c = effectiveCategory(i)
    counts[c] = (counts[c] || 0) + 1
  }
  return CATEGORY_ORDER.filter((c) => counts[c]).map((id) => ({ id, label: CATEGORY_NAMES[id] || id, count: counts[id] }))
}

const byLabel = (a, b) => a.label.localeCompare(b.label)

export function makerOptions(items, category) {
  const names = new Set()
  for (const i of items || []) {
    if (i.manufacturer_name && (category === 'all' || effectiveCategory(i) === category)) names.add(i.manufacturer_name)
  }
  return [...names].map((n) => ({ value: n, label: n })).sort(byLabel)
}

export function setOptions(items, category, brand) {
  if (!brand) return []
  const sets = new Set()
  for (const i of items || []) {
    if (i.manufacturer_name !== brand) continue
    if (category !== 'all' && effectiveCategory(i) !== category) continue
    const s = extractSetName(i.name, i.manufacturer_name)
    if (s) sets.add(s)
  }
  return [...sets].map((s) => ({ value: s, label: s })).sort(byLabel)
}

export function rarityOptions(items) {
  const seen = new Set((items || []).map((i) => i.rarity))
  return RARITY_ORDER.filter((r) => seen.has(r)).map((r) => ({ value: r, label: r }))
}

// A sub-type filter's choices: the values present in this category's items.
export function dimensionOptions(items, dim, category) {
  const seen = new Set()
  for (const i of items || []) {
    if (effectiveCategory(i) !== category) continue
    for (const v of dimValues(i, dim)) seen.add(v)
  }
  if (dim.numeric) {
    return [...seen].filter((v) => v !== '').sort((a, b) => Number(a) - Number(b)).map((v) => ({ value: v, label: `${dim.label} ${v}` }))
  }
  return Object.entries(dim.values || {}).filter(([v]) => seen.has(v)).map(([value, label]) => ({ value, label }))
}

export function dimensionLabel(dim, value) {
  return dim.values?.[value] || value
}

// ── What a tile shows ────────────────────────────────────────────────────────

function num(v) {
  const n = typeof v === 'string' ? parseFloat(v) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

function fmt(v) {
  const n = num(v)
  if (n === null) return null
  if (Math.abs(n) >= 1000) return Math.round(n).toLocaleString('en-US')
  return String(Number(n.toFixed(1)))
}

// A resistance figure is the share of damage that gets through, so the
// resistance a player reads is the rest of it.
function resistance(v) {
  const n = num(v)
  return n === null ? null : `${Math.round((1 - n) * 100)}%`
}

const n = (label, value, unit) => (value === null ? null : unit ? { label, value, unit } : { label, value })

const SHIP_COMPONENT_STAT = {
  PowerPlant: ['Power', 'power_output'],
  Cooler: ['Cooling', 'cooling_rate'],
  Shield: ['Shield HP', 'shield_hp'],
}

// Up to four numbers that matter most for the item's category. A figure the
// data lacks is left out, never shown as a dash or "NaN".
export function itemNumbers(item) {
  const i = item || {}
  const out = (() => {
    switch (effectiveCategory({ category: i.category, type: i.type })) {
      case 'weapon':
        return [n('DPS', fmt(i.dps)), n('Range', fmt(i.effective_range), 'm'), n('Fire rate', fmt(i.rounds_per_minute), 'rpm')]
      case 'melee':
        return [n('Damage', fmt(i.melee_damage)), n('Heavy', fmt(i.melee_heavy_damage))]
      case 'armour':
        return [n('Physical', resistance(i.resist_physical)), n('Energy', resistance(i.resist_energy)), n('Distortion', resistance(i.resist_distortion))]
      case 'ship_weapon':
        return [n('DPS', fmt(i.dps)), n('Size', fmt(i.comp_size)), n('Grade', i.comp_grade || null)]
      case 'ship_component': {
        const [label, key] = SHIP_COMPONENT_STAT[i.type] || []
        return [n('Size', fmt(i.comp_size)), n('Grade', i.comp_grade || null), label ? n(label, fmt(i[key])) : null]
      }
      case 'missile':
        return [n('Damage', fmt(i.missile_damage)), n('Lock time', fmt(i.lock_time), 's'), n('Speed', fmt(i.missile_speed), 'm/s')]
      case 'consumable':
        return [n('Heal', fmt(i.heal_amount))]
      case 'utility':
        return [n('Heal', fmt(i.heal_amount)), n('Blast radius', fmt(i.utility_blast_radius), 'm')]
      case 'attachment': {
        const zoom = num(i.zoom_scale)
        return [n('Zoom', zoom && zoom > 0 ? fmt(zoom) : null, 'x')]
      }
      case 'clothing':
        return [n('Storage', formatMicroScu(i.storage_capacity))]
      case 'carryable':
        return [n('Mass', fmt(i.carryable_mass), 'kg')]
      default:
        return []
    }
  })()
  return out.filter(Boolean)
}

export function itemName(item) {
  return item._build ? item.name : humanizeRawDisplayName(item.name)
}

// The line under a tile's name: category (when browsing all), maker, rarity,
// and how many the player crafted.
export function itemSummary(item, { withCategory = false, crafted = 0 } = {}) {
  if (item._build) return `Your build of ${humanizeRawDisplayName(item._build.baseName)}`
  const parts = []
  if (withCategory) parts.push(CATEGORY_ONE[effectiveCategory(item)] || 'Other')
  if (item.manufacturer_name) parts.push(item.manufacturer_name)
  if (item.rarity && item.rarity !== 'N/A') parts.push(item.rarity)
  if (crafted > 0) parts.push(`${crafted} crafted`)
  return parts.join(', ')
}

// Where an item can be had, in words: "Found in shops, NPCs".
export function sourcesNote(item) {
  if (item._build) return null
  const found = SOURCE_DEFS.filter(({ key }) => item[`has_${key}`]).map(({ label }) => (label === 'NPCs' ? label : label.toLowerCase()))
  return found.length ? `Found in ${found.join(', ')}` : null
}

const DAY_MS = 24 * 60 * 60 * 1000
const FEATURE_RARITIES = ['Rare', 'Epic', 'Legendary']

// Today's item: a rare-or-better item with a render, the same one all day.
export function featuredItem(items, now = new Date()) {
  const withRender = (items || []).filter((i) => i.render && !i._build)
  const rare = withRender.filter((i) => FEATURE_RARITIES.includes(i.rarity))
  const pool = (rare.length ? rare : withRender).sort((a, b) => a.uuid.localeCompare(b.uuid))
  if (pool.length === 0) return null
  return pool[Math.floor(now.getTime() / DAY_MS) % pool.length]
}

// ── Compare ──────────────────────────────────────────────────────────────────

const RESIST = 'resist'
const COMPARE_ROWS = {
  weapon: [
    { key: 'dps', label: 'DPS', better: 'high' },
    { key: 'damage_type', label: 'Damage type' },
    { key: 'rounds_per_minute', label: 'Fire rate', unit: 'rpm', better: 'high' },
    { key: 'effective_range', label: 'Range', unit: 'm', better: 'high' },
    { key: 'ammo_capacity', label: 'Ammo', better: 'high' },
  ],
  armour: [
    { key: 'resist_physical', label: 'Physical resistance', format: RESIST, better: 'low' },
    { key: 'resist_energy', label: 'Energy resistance', format: RESIST, better: 'low' },
    { key: 'resist_distortion', label: 'Distortion resistance', format: RESIST, better: 'low' },
    { key: 'atmosphere_capacity', label: 'EVA support', better: 'high' },
  ],
  ship_component: [
    { key: 'comp_size', label: 'Size' },
    { key: 'comp_grade', label: 'Grade' },
    { key: 'power_output', label: 'Power output', better: 'high' },
    { key: 'cooling_rate', label: 'Cooling rate', better: 'high' },
    { key: 'shield_hp', label: 'Shield HP', better: 'high' },
    { key: 'shield_regen', label: 'Shield regen', unit: '/s', better: 'high' },
    { key: 'hp', label: 'HP', better: 'high' },
    { key: 'mass', label: 'Mass', unit: 'kg', better: 'low' },
    { key: 'em_signature', label: 'EM signature', better: 'low' },
  ],
  ship_weapon: [
    { key: 'dps', label: 'DPS', better: 'high' },
    { key: 'damage_type', label: 'Damage type' },
    { key: 'comp_size', label: 'Size' },
    { key: 'comp_grade', label: 'Grade' },
  ],
  missile: [
    { key: 'missile_damage', label: 'Damage', better: 'high' },
    { key: 'tracking_signal', label: 'Tracking' },
    { key: 'lock_time', label: 'Lock time', unit: 's', better: 'low' },
    { key: 'missile_speed', label: 'Speed', unit: 'm/s', better: 'high' },
  ],
  consumable: [{ key: 'heal_amount', label: 'Heal', better: 'high' }],
  attachment: [{ key: 'zoom_scale', label: 'Zoom', unit: 'x', better: 'high' }],
}

// A compare row's figure as text, or null when the item has none.
export function compareValue(item, row) {
  const raw = item[row.key]
  if (raw == null || raw === '') return null
  if (row.format === RESIST) return resistance(raw)
  const f = fmt(raw)
  if (f === null) return String(raw)
  return row.unit ? `${f} ${row.unit}` : f
}

// The rows worth showing: those at least one chosen item has a figure for.
export function compareRows(category, items) {
  return (COMPARE_ROWS[category] || []).filter((row) => items.some((i) => compareValue(i, row) !== null))
}

// Which item's figure is best, or null when it is a tie or there is no rule.
export function compareBest(items, row) {
  if (!row.better) return null
  const values = items.map((i) => num(i[row.key]))
  const valid = values.filter((v) => v !== null)
  if (valid.length < 2) return null
  const best = row.better === 'high' ? Math.max(...valid) : Math.min(...valid)
  if (valid.every((v) => v === best)) return null
  return values.indexOf(best)
}
