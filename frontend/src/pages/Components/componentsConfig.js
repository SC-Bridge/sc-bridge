// What the Components page shows, sorts and filters (UX overhaul plan 20). Pure.
//
// Units follow the extractor, as on the ship detail page and the part picker
// (ShipDetail/componentStats): times are game seconds, quantum speed is cm/s,
// power figures are counts and radar_range is the sensor's sensitivity.
// Quantum range is in an unknown unit, so it is not shown.
import { speed, seconds, detailStats } from '../ShipDetail/componentStats'

// Address slug → API type and names.
export const COMPONENT_TYPES = {
  weapons: { apiType: 'weapon', label: 'Weapons' },
  shields: { apiType: 'shield', label: 'Shields' },
  coolers: { apiType: 'cooler', label: 'Coolers' },
  'power-plants': { apiType: 'power', label: 'Power plants' },
  'quantum-drives': { apiType: 'quantum_drive', label: 'Quantum drives' },
  turrets: { apiType: 'turret', label: 'Turrets' },
  missiles: { apiType: 'missile', label: 'Missiles' },
  sensors: { apiType: 'sensor', label: 'Sensors' },
}

export function getTypeConfig(slug) {
  return COMPONENT_TYPES[slug] ?? null
}

const num = (v, digits = 0) => Number(v).toLocaleString(undefined, { maximumFractionDigits: digits })
const oneDp = (v) => num(v, 1)
const count = (v) => num(v, 2)
const perSecond = (v) => `${num(v)}/s`
const percent = (v) => `${num(v * 100, 1)}%`
const metres = (v) => `${num(v)} m`
const mass = (v) => `${num(v)} kg`
const plain = (v) => (typeof v === 'number' ? v.toLocaleString(undefined, { maximumSignificantDigits: 4 }) : String(v))

// 'MidRangeRadar' → 'Mid range radar'. The game's UNDEFINED means none.
export function words(raw) {
  if (raw == null || raw === '' || raw === 'UNDEFINED') return null
  const spaced = String(raw).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
  return spaced[0].toUpperCase() + spaced.slice(1)
}

// better: which way wins in a comparison; none for words.
const col = (key, label, format, better) => ({ key, label, format, better })

const POWER_DRAW = col('power_draw', 'Power draw', count, 'low')
const EM = col('em_signature', 'EM signature', num, 'low')
const HP = col('hp', 'HP', num, 'high')
const MASS = col('mass', 'Mass', mass, 'low')

// The table's columns per type. The first two stay on phones.
const KEY_COLUMNS = {
  weapon: [
    col('dps', 'DPS', oneDp, 'high'),
    col('damage_per_shot', 'Alpha', oneDp, 'high'),
    col('rounds_per_minute', 'Fire rate', (v) => `${num(v)} RPM`, 'high'),
    col('effective_range', 'Range', metres, 'high'),
    col('projectile_speed', 'Projectile speed', (v) => `${num(v)} m/s`, 'high'),
    col('damage_type', 'Damage type', plain),
    POWER_DRAW,
  ],
  shield: [
    col('shield_hp', 'Shield HP', num, 'high'),
    col('shield_regen', 'Regen', perSecond, 'high'),
    col('regen_delay', 'Regen delay', seconds, 'low'),
    col('resist_physical', 'Physical', percent, 'high'),
    col('resist_distortion', 'Distortion', percent, 'high'),
    POWER_DRAW,
  ],
  cooler: [
    col('cooling_rate', 'Cooling', perSecond, 'high'),
    POWER_DRAW,
    col('overheat_temperature', 'Overheat', plain, 'high'),
    EM,
  ],
  power: [
    col('power_output', 'Output', count, 'high'),
    EM,
    col('base_heat_generation', 'Heat', plain, 'low'),
    col('distortion_max', 'Distortion max', num, 'high'),
  ],
  quantum_drive: [
    col('quantum_speed', 'Speed', speed, 'high'),
    col('spool_time', 'Spool time', seconds, 'low'),
    col('cooldown_time', 'Cooldown', seconds, 'low'),
    col('fuel_rate', 'Fuel rate', plain, 'low'),
    POWER_DRAW,
  ],
  turret: [HP, MASS, col('sub_type', 'Type', words)],
  missile: [HP, MASS, col('missile_type', 'Type', plain)],
  sensor: [col('radar_range', 'Sensitivity', count, 'high'), EM, POWER_DRAW],
}

export const PHONE_COLUMNS = 2

export function keyColumns(apiType) {
  return KEY_COLUMNS[apiType] ?? []
}

// The compare table: the key columns, then the common figures they leave out.
export function compareColumns(apiType) {
  const own = keyColumns(apiType)
  const keys = new Set(own.map((c) => c.key))
  return [...own, ...[POWER_DRAW, HP, MASS, EM].filter((c) => !keys.has(c.key))]
}

// A column's text for one component, or null where it has no figure.
export function cellValue(item, column) {
  const v = item[column.key]
  if (v == null || v === '') return null
  if (typeof v === 'number' && !Number.isFinite(v)) return null
  const format = column.format ?? plain
  return format(v)
}

// The order the API sends: the type's main figure, highest first.
export function defaultSort(apiType) {
  const first = keyColumns(apiType).find((c) => c.better === 'high')
  return first ? { key: first.key, dir: 'desc' } : { key: 'name', dir: 'asc' }
}

export function sortOptions(columns) {
  return [
    { value: 'name:asc', label: 'Name, A to Z' },
    { value: 'name:desc', label: 'Name, Z to A' },
    { value: 'size:desc', label: 'Size, largest first' },
    { value: 'size:asc', label: 'Size, smallest first' },
    ...columns.filter((c) => c.better).flatMap((c) => [
      { value: `${c.key}:desc`, label: `${c.label}, highest first` },
      { value: `${c.key}:asc`, label: `${c.label}, lowest first` },
    ]),
  ]
}

// Missing values go last whichever way the sort runs.
export function sortComponents(items, key, dir) {
  const sign = dir === 'asc' ? 1 : -1
  return [...items].sort((a, b) => {
    const va = a[key]
    const vb = b[key]
    const ma = va == null || va === ''
    const mb = vb == null || vb === ''
    if (ma || mb) return ma === mb ? 0 : ma ? 1 : -1
    if (typeof va === 'string' || typeof vb === 'string') return sign * String(va).localeCompare(String(vb))
    return sign * (va - vb)
  })
}

export function searchComponents(items, q) {
  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return items
  return items.filter((c) => {
    const text = `${c.name ?? ''} ${c.manufacturer_name ?? ''} ${c.sub_type ?? ''}`.toLowerCase()
    return tokens.every((t) => text.includes(t))
  })
}

// Filters per type. key is the address name: f_<key> keeps, fx_<key> drops,
// each a comma list (older links may hold several).
const MAKER = { key: 'mfr', field: 'manufacturer_name', label: 'Maker', all: 'All makers' }
const SIZE = { key: 'size', field: 'size', label: 'Size', all: 'All sizes', numeric: true, name: (v) => `Size ${v}` }
const GRADE = { key: 'grade', field: 'grade', label: 'Grade', all: 'All grades', numeric: true, name: (v) => `Grade ${v}` }
const SUB_TYPE = { key: 'sub_type', field: 'sub_type', label: 'Type', all: 'All types', name: words }

export const FILTERS = {
  weapon: [MAKER, SIZE, GRADE, SUB_TYPE, { key: 'dmg_type', field: 'damage_type', label: 'Damage type', all: 'All damage types' }],
  turret: [MAKER, SIZE, GRADE, SUB_TYPE],
  shield: [MAKER, SIZE, GRADE],
  cooler: [MAKER, SIZE, GRADE],
  power: [MAKER, SIZE, GRADE],
  quantum_drive: [MAKER, SIZE, GRADE],
  missile: [
    MAKER, SIZE,
    { key: 'tracking', field: 'tracking_signal', label: 'Tracking', all: 'All tracking' },
    { key: 'mtype', field: 'missile_type', label: 'Type', all: 'All types' },
  ],
  sensor: [MAKER, SIZE, GRADE, SUB_TYPE],
}

export function filtersFor(apiType) {
  return FILTERS[apiType] ?? []
}

// The values a filter can take in this data, in words; fewer than two means
// the filter has nothing to choose between.
export function filterOptions(items, dim) {
  const values = new Set()
  for (const item of items) {
    const v = item[dim.field]
    if (v == null || v === '' || v === 'UNDEFINED') continue
    values.add(String(v))
  }
  const sorted = [...values].sort(dim.numeric ? (a, b) => Number(a) - Number(b) : (a, b) => a.localeCompare(b))
  const name = dim.name ?? ((v) => v)
  return sorted.map((value) => ({ value, label: name(value) ?? value }))
}

const listParam = (params, name) => (params.get(name) || '').split(',').filter(Boolean)

export function applyFilters(items, dims, params) {
  let result = items
  for (const dim of dims) {
    const keep = new Set(listParam(params, `f_${dim.key}`))
    const drop = new Set(listParam(params, `fx_${dim.key}`))
    if (keep.size) result = result.filter((c) => c[dim.field] != null && keep.has(String(c[dim.field])))
    if (drop.size) result = result.filter((c) => c[dim.field] == null || !drop.has(String(c[dim.field])))
  }
  return result
}

export function activeFilterCount(dims, params) {
  return dims.filter((d) => params.get(`f_${d.key}`) || params.get(`fx_${d.key}`)).length
}

// 'Maker, Size 2, Grade 1' under a component's name.
export function summary(item, { withClass = false } = {}) {
  return [
    item.manufacturer_name,
    item.size != null ? `Size ${item.size}` : null,
    item.grade != null ? `Grade ${item.grade}` : null,
    withClass && item.class && item.class !== 'None' ? item.class : null,
  ].filter(Boolean).join(', ')
}

// Every number for the detail sheet, as on the ship detail page.
export function componentFacts(item, apiType) {
  return detailStats({ ...item, port_type: apiType })
}
