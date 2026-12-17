// Ship component facts for the Components, Weapons and Salvage tabs (UX
// overhaul plan 16b). Pure: rows of the /ships/:slug/loadout response in,
// labelled values out. A zero or missing stat is left out.
//
// Units follow what the extractor writes (tools ship_components_core and
// ship_misc): times are game seconds, power output and draw are plain counts,
// radar_range is the sensor's sensitivity, and quantum_range is the drive's
// disconnect range in an unknown unit, so it is not shown.

export const COMPONENT_TYPES = new Set(['power', 'cooler', 'shield', 'quantum_drive', 'sensor', 'jump_drive'])
export const WEAPON_TYPES = new Set(['weapon', 'turret', 'missile', 'countermeasure', 'mining_laser', 'salvage_head', 'salvage_module', 'qed'])

const num = (v, digits = 0) => v.toLocaleString(undefined, { maximumFractionDigits: digits })

const count = (v) => num(v, 2)

export function speed(cmPerSec) {
  const kmPerSec = cmPerSec / 100000
  if (kmPerSec >= 1000) return `${num(kmPerSec / 1000, 2)} Mm/s`
  return `${num(kmPerSec, 1)} km/s`
}

export const seconds = (v) => `${num(v, 1)} s`
const perSecond = (v) => `${num(v)}/s`
const mass = (v) => `${num(v)} kg`
const percent = (v) => `${num(v * 100, 1)}%`
const metres = (v) => `${num(v)} m`
const degrees = (v) => `${v}°`
const compact = (v) => {
  if (v >= 1_000_000) return `${num(v / 1_000_000, 1)}M`
  if (v >= 100_000) return `${num(v / 1_000)}K`
  return num(v)
}
const plain = (v) => (typeof v === 'number' ? v.toLocaleString(undefined, { maximumSignificantDigits: 4 }) : String(v))

// The size a row shows: the fitted component's, else the port's.
export function sizeOf(item) {
  if (item.component_size != null) return item.component_size
  return item.size_max > 0 ? item.size_max : null
}

// One or two figures for a row, by port type.
const ROW_STATS = {
  power: [['power_output', 'Output', count]],
  shield: [['shield_hp', 'HP', num], ['shield_regen', 'Regen', perSecond]],
  cooler: [['cooling_rate', 'Cooling', perSecond]],
  quantum_drive: [['quantum_speed', 'Speed', speed], ['spool_time', 'Spool', seconds]],
  weapon: [['dps', 'DPS', (v) => num(v, 1)]],
  mining_laser: [['dps', 'DPS', (v) => num(v, 1)]],
}

// Every fact for the detail sheet, by port type; COMMON adds what the type
// list does not cover.
const DETAIL_STATS = {
  power: [['power_output', 'Power output', count], ['overheat_temperature', 'Overheat temperature', plain], ['base_heat_generation', 'Heat generation', plain], ['distortion_max', 'Distortion max', num]],
  shield: [
    ['shield_hp', 'Shield HP', num], ['shield_regen', 'Regen rate', (v) => `${num(v, 1)}/s`],
    ['regen_delay', 'Regen delay', seconds], ['downed_regen_delay', 'Downed regen delay', seconds],
    ['resist_physical', 'Physical resistance', percent], ['resist_energy', 'Energy resistance', percent],
    ['resist_distortion', 'Distortion resistance', percent], ['resist_thermal', 'Thermal resistance', percent],
  ],
  cooler: [['cooling_rate', 'Cooling rate', perSecond], ['overheat_temperature', 'Overheat temperature', plain], ['distortion_max', 'Distortion max', num]],
  quantum_drive: [
    ['quantum_speed', 'Speed', speed],
    ['fuel_rate', 'Fuel rate', plain], ['spool_time', 'Spool time', seconds], ['cooldown_time', 'Cooldown', seconds],
    ['stage1_accel', 'Stage 1 acceleration', compact], ['stage2_accel', 'Stage 2 acceleration', compact],
  ],
  weapon: [
    ['dps', 'DPS', (v) => num(v, 1)], ['damage_per_shot', 'Damage per shot', (v) => num(v, 1)], ['damage_type', 'Damage type', plain],
    ['rounds_per_minute', 'Fire rate', (v) => `${num(v)} RPM`], ['effective_range', 'Effective range', metres],
    ['ammo_container_size', 'Ammo capacity', plain], ['projectile_speed', 'Projectile speed', (v) => `${num(v)} m/s`],
    ['fire_modes', 'Fire modes', plain], ['heat_per_shot', 'Heat per shot', plain], ['power_draw', 'Power draw', count],
  ],
  turret: [
    ['rotation_speed', 'Rotation speed', (v) => `${v}°/s`], ['min_pitch', 'Min pitch', degrees], ['max_pitch', 'Max pitch', degrees],
    ['min_yaw', 'Min yaw', degrees], ['max_yaw', 'Max yaw', degrees], ['gimbal_type', 'Gimbal type', plain],
  ],
  missile: [
    ['damage', 'Damage', num], ['blast_radius', 'Blast radius', plain], ['tracking_signal', 'Tracking', plain],
    ['lock_time', 'Lock time', plain], ['speed', 'Speed', (v) => `${num(v)} m/s`], ['lock_range', 'Lock range', metres],
  ],
  sensor: [['radar_range', 'Sensitivity', count], ['power_draw', 'Power draw', count]],
  mining_laser: [['dps', 'DPS', (v) => num(v, 1)], ['power_draw', 'Power draw', count], ['effective_range', 'Range', metres]],
  qed: [['qed_range', 'QED range', plain], ['qed_strength', 'QED strength', plain]],
}

const COMMON = [
  ['power_output', 'Power output', count], ['hp', 'HP', num], ['mass', 'Mass', mass],
  ['em_signature', 'EM signature', num], ['thrust_force', 'Thrust', (v) => `${num(v)} N`], ['fuel_burn_rate', 'Fuel burn rate', plain],
]

const has = (v) => v != null && v !== 0 && v !== ''

function collect(item, defs) {
  return defs.filter(([key]) => has(item[key])).map(([key, label, fmt]) => ({ key, label, value: fmt(item[key]) }))
}

export function rowStats(item) {
  return collect(item, ROW_STATS[item.port_type] || []).map(({ label, value }) => ({ label, value }))
}

export function detailStats(item) {
  const own = collect(item, DETAIL_STATS[item.port_type] || [])
  const shown = new Set(own.map((s) => s.key))
  const common = collect(item, COMMON).filter((s) => !shown.has(s.key))
  return [...own, ...common].map(({ label, value }) => ({ label, value }))
}

// hardpoint_power_plant_01 → Power plant 01
function portName(raw) {
  if (!raw) return null
  const words = raw.replace(/^hardpoint_/i, '').replace(/_/g, ' ').trim().toLowerCase()
  return words ? words[0].toUpperCase() + words.slice(1) : null
}

export function portFacts(item) {
  const { size_min: lo, size_max: hi } = item
  return [
    { label: 'Port', value: portName(item.port_name) },
    { label: 'Size range', value: lo == null || hi == null ? null : lo === hi ? `Size ${lo}` : `Size ${lo}–${hi}` },
  ]
}

// Loadout rows for one tab, grouped by category in the order they arrive.
// Weapons mounted on a turret are taken out of their own category and hung
// on the turret instead.
export function groupLoadout(items) {
  const turretIds = new Set(items.filter((i) => i.port_type === 'turret').map((i) => i.port_id))
  const mounted = new Map()
  const groups = new Map()
  for (const item of items) {
    if (turretIds.has(item.parent_port_id)) {
      if (!mounted.has(item.parent_port_id)) mounted.set(item.parent_port_id, [])
      mounted.get(item.parent_port_id).push(item)
      continue
    }
    const cat = item.category_label || 'Other'
    if (!groups.has(cat)) groups.set(cat, [])
    groups.get(cat).push(item)
  }
  return [...groups.entries()].map(([category, rows]) => ({
    category,
    rows: rows.map((row) => ({ ...row, mounted: mounted.get(row.port_id) || [] })),
  }))
}
