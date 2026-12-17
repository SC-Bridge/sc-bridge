// What the part picker shows, sorts and filters (UX overhaul plan 18). Pure.
//
// Units follow the extractor, as on the ship detail page (componentStats):
// times are game seconds, quantum speed is cm/s, power figures are counts and
// radar_range is the sensor's sensitivity. Quantum range is in an unknown unit,
// so it is not offered.
import { speed, seconds } from '../ShipDetail/componentStats'

const num = (v, digits = 0) => Number(v).toLocaleString(undefined, { maximumFractionDigits: digits })
const oneDp = (v) => num(v, 1)
const count = (v) => num(v, 2)
const plain = (v) => (typeof v === 'number' ? v.toLocaleString(undefined, { maximumSignificantDigits: 4 }) : String(v))
const percent = (v) => `${num(v * 100, 1)}%`

const col = (key, label, format = plain) => ({ key, label, format })

const WEAPON = [
  col('dps', 'DPS', oneDp),
  col('damage_per_shot', 'Alpha', oneDp),
  col('rounds_per_minute', 'Fire rate', (v) => `${num(v)} RPM`),
  col('effective_range', 'Range', (v) => `${num(v)} m`),
  col('ammo_container_size', 'Ammo', num),
  col('power_draw', 'Power draw', count),
]
const SENSOR = [col('radar_range', 'Sensitivity', count)]

const COLUMNS = {
  weapon: WEAPON,
  mining_laser: WEAPON,
  salvage_head: WEAPON,
  turret: [col('dps', 'DPS', oneDp), col('damage_per_shot', 'Alpha', oneDp), col('rotation_speed', 'Rotation', (v) => `${v}°/s`)],
  shield: [
    col('shield_hp', 'HP', num),
    col('shield_regen', 'Regen', (v) => `${num(v, 1)}/s`),
    col('regen_delay', 'Regen delay', seconds),
    col('resist_physical', 'Physical', percent),
    col('resist_energy', 'Energy', percent),
    col('resist_distortion', 'Distortion', percent),
  ],
  cooler: [col('cooling_rate', 'Cooling', (v) => `${num(v)}/s`), col('max_temperature', 'Max temperature', num)],
  power: [col('power_output', 'Output', count), col('overpower_performance', 'Overpower'), col('overclock_performance', 'Overclock')],
  quantum_drive: [col('quantum_speed', 'Speed', speed), col('fuel_rate', 'Fuel rate'), col('spool_time', 'Spool time', seconds)],
  sensor: SENSOR,
  qed: SENSOR,
  countermeasure: SENSOR,
  missile: [col('damage', 'Damage', num), col('tracking_signal', 'Tracking'), col('lock_time', 'Lock time'), col('speed', 'Speed', (v) => `${num(v)} m/s`)],
}

const DEFAULT_KEY = {
  weapon: 'dps', turret: 'dps', mining_laser: 'dps', shield: 'shield_hp', cooler: 'cooling_rate',
  power: 'power_output', quantum_drive: 'quantum_speed', sensor: 'radar_range', qed: 'radar_range', missile: 'damage',
}

// Mining and salvage parts sit on turret-type ports; read them as their own kind.
const TYPE_TO_PORT = {
  WeaponMining: 'mining_laser',
  MiningModifier: 'mining_laser',
  SalvageHead: 'salvage_head',
  SalvageModifier: 'salvage_module',
  TractorBeam: 'turret',
}

export function pickerColumns(portType) {
  return COLUMNS[portType] || []
}

export function resolvedType(components, portType) {
  return TYPE_TO_PORT[components?.[0]?.type] || portType
}

// 'key:dir'
export function defaultSort(portType) {
  const key = DEFAULT_KEY[portType]
  return key ? `${key}:desc` : 'name:asc'
}

export function sortOptions(columns) {
  return [
    { value: 'name:asc', label: 'Name, A to Z' },
    { value: 'name:desc', label: 'Name, Z to A' },
    ...columns.flatMap((c) => [
      { value: `${c.key}:desc`, label: `${c.label}, highest first` },
      { value: `${c.key}:asc`, label: `${c.label}, lowest first` },
    ]),
  ]
}

export function filterParts(parts, { text = '', maker = '', damage = '', showSmaller = false, maxSize = 0 } = {}) {
  const needle = text.trim().toLowerCase()
  return parts.filter((p) => {
    if (!showSmaller && maxSize > 0 && p.size < maxSize) return false
    if (needle && !p.name?.toLowerCase().includes(needle) && !p.manufacturer_name?.toLowerCase().includes(needle)) return false
    if (maker && p.manufacturer_name !== maker) return false
    if (damage && p.damage_type !== damage) return false
    return true
  })
}

export function sortParts(parts, key, dir) {
  const sign = dir === 'asc' ? 1 : -1
  return [...parts].sort((a, b) => {
    const va = a[key]
    const vb = b[key]
    if (va == null && vb == null) return 0
    if (va == null) return 1
    if (vb == null) return -1
    if (typeof va === 'string') return sign * va.localeCompare(vb)
    return sign * (va - vb)
  })
}

// Where the player can get a part.
export function availability(part) {
  if (part.in_collection) return 'In your collection'
  const ship = part.on_ships?.[0]
  if (ship) return `On ${ship.custom_name || ship.ship_name}`
  const shops = part.shops || []
  const priced = shops.map((s) => Number(s.buy_price)).filter((p) => p > 0)
  if (priced.length) return `${num(Math.min(...priced))} aUEC`
  if (shops.length) return 'Sold in shops'
  return 'Not sold'
}

// One labelled value per column; null where the part has no figure.
export function cells(part, columns) {
  return columns.map((c) => {
    const v = part[c.key]
    const usable = v != null && v !== '' && !(typeof v === 'number' && !Number.isFinite(v))
    return { key: c.key, label: c.label, value: usable ? c.format(v) : null }
  })
}
