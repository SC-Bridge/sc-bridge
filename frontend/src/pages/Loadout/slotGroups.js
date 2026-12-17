// Loadout view (UX overhaul plan 17a): the ship's slots grouped by type, and
// the totals of what is fitted. Pure: loadout rows in, groups and labelled
// values out.
//
// Units follow what the extractor writes (see ShipDetail/componentStats):
// times are game seconds, power output and draw are plain counts, quantum
// speed is cm/s, and quantum range is in an unknown unit, so it is not shown.

import { PORT_CATEGORY_ORDER, getPortCategory, aggregateCombatStats } from './loadoutHelpers'
import { speed, seconds } from '../ShipDetail/componentStats'

// Child ports that only hold ammunition, wiring or a turret's radar screen
// (listed as a weapon port), never a part to show.
const NOISE_PORTS = new Set(['ammo_slot', 'weapon_controller', 'ammo_box', 'screen_radar'])

const isTurretHousing = (c) => !c.parent_port_id && (c.port_type === 'turret' || (c.port_type === 'weapon' && c.weapon_count > 1))

export const isMissileRack = (c) => c.mount_type === 'MissileLauncher' || c.component_type === 'MissileLauncher'

// Slots by type, in PORT_CATEGORY_ORDER. Weapons on a turret go to Turrets,
// racks to Missiles or Torpedoes, jump drives to Quantum Drives and point
// defence guns to their own group.
export function groupSlots(components) {
  if (!components) return []
  const turretIds = new Set(components.filter(isTurretHousing).map((c) => c.port_id))
  const groups = {}
  for (const comp of components) {
    if (NOISE_PORTS.has(comp.port_name)) continue
    if (comp.size_max === 0 && !comp.component_name) continue
    const portName = (comp.port_name || '').toLowerCase()
    const onTurret = (comp.parent_port_id && turretIds.has(comp.parent_port_id)) || turretIds.has(comp.port_id)
    const rack = isMissileRack(comp)
    const pdc = portName.includes('pdc')
    const label = rack && portName.includes('torpedo') ? 'Torpedoes'
      : rack ? 'Missiles'
      : comp.port_type === 'jump_drive' ? 'Quantum Drives'
      : pdc ? 'Point Defense'
      : onTurret ? 'Turrets'
      : getPortCategory(comp.port_type, comp.category_label)
    if (!groups[label]) groups[label] = { label, portType: pdc || onTurret ? 'turret' : comp.port_type, items: [] }
    groups[label].items.push(comp)
  }
  return PORT_CATEGORY_ORDER.filter((label) => groups[label]).map((label) => groups[label])
}

// The rows with the player's chosen parts in place of the stock ones.
export function applyOverrides(components, overrides) {
  if (!components) return []
  return components.map((c) => (overrides[c.port_id] ? { ...c, ...overrides[c.port_id] } : c))
}

const n = (v) => Number(v) || 0

// Totals of the fitted parts. components: rows with any overrides applied.
export function loadoutTotals(components) {
  const t = {
    power: 0, powerDraw: 0, powerDrawMin: 0, cooling: 0, thermalOutput: 0,
    shieldHp: 0, shieldRegen: 0, resistPhysical: 0, resistEnergy: 0, resistDistortion: 0,
    qtSpeed: 0, qtFuelRate: 0, qtSpool: 0, mass: 0, emSignature: 0,
  }
  let shields = 0
  for (const c of components || []) {
    const type = c.port_type
    if (type === 'power') t.power += n(c.power_output)
    else if (type === 'cooler') t.cooling += n(c.cooling_rate)
    else if (type === 'shield') {
      t.shieldHp += n(c.shield_hp)
      t.shieldRegen += n(c.shield_regen)
      t.resistPhysical += n(c.resist_physical)
      t.resistEnergy += n(c.resist_energy)
      t.resistDistortion += n(c.resist_distortion)
      shields += 1
    } else if (type === 'quantum_drive') {
      t.qtSpeed = Math.max(t.qtSpeed, n(c.quantum_speed))
      t.qtFuelRate = n(c.fuel_rate)
      t.qtSpool = n(c.spool_time)
    }
    if (type !== 'power') {
      t.powerDraw += n(c.power_draw)
      t.powerDrawMin += n(c.power_draw_min)
      t.thermalOutput += n(c.thermal_output)
    }
    t.mass += n(c.mass)
    t.emSignature += n(c.em_signature)
  }
  if (shields > 0) {
    t.resistPhysical /= shields
    t.resistEnergy /= shields
    t.resistDistortion /= shields
  }
  const combat = aggregateCombatStats(components || [])
  return {
    ...t,
    dps: combat.totalDps,
    alpha: combat.totalAlpha,
    dpsPhysical: combat.dpsPhysical,
    dpsEnergy: combat.dpsEnergy,
    dpsDistortion: combat.dpsDistortion,
    dpsThermal: combat.dpsThermal,
  }
}

const whole = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 0 })
const count = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 2 })
const perSecond = (v) => `${whole(v)}/s`
const percent = (v) => `${(v * 100).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`
const significant = (v) => v.toLocaleString(undefined, { maximumSignificantDigits: 4 })

const SECTIONS = [
  ['Firepower', [
    ['dps', 'DPS', whole], ['alpha', 'Alpha', whole],
    ['dpsPhysical', 'Ballistic DPS', whole], ['dpsEnergy', 'Energy DPS', whole],
    ['dpsDistortion', 'Distortion DPS', whole], ['dpsThermal', 'Thermal DPS', whole],
  ]],
  ['Shields', [
    ['shieldHp', 'Shield HP', whole], ['shieldRegen', 'Regen', perSecond],
    ['resistPhysical', 'Physical resistance', percent], ['resistEnergy', 'Energy resistance', percent],
    ['resistDistortion', 'Distortion resistance', percent],
  ]],
  ['Power', [['power', 'Output', count], ['powerDrawMin', 'Idle draw', count], ['powerDraw', 'Max draw', count]]],
  ['Cooling', [['cooling', 'Cooling rate', perSecond], ['thermalOutput', 'Heat output', perSecond]]],
  ['Quantum', [['qtSpeed', 'Speed', speed], ['qtSpool', 'Spool time', seconds], ['qtFuelRate', 'Fuel rate', significant]]],
  ['Signature', [['mass', 'Component mass', (v) => `${whole(v)} kg`], ['emSignature', 'EM signature', whole]]],
]

// The totals as titled sections of { label, value, was }. was is the stock
// value, given only when the player's parts change what is shown. A total
// that is zero both ways is left out, and so is a section with none left.
export function totalsSections(stock, now) {
  return SECTIONS.map(([title, defs]) => ({
    title,
    rows: defs
      .filter(([key]) => n(stock[key]) !== 0 || n(now[key]) !== 0)
      .map(([key, label, fmt]) => {
        const value = fmt(n(now[key]))
        const was = fmt(n(stock[key]))
        return was === value ? { label, value } : { label, value, was }
      }),
  })).filter((s) => s.rows.length > 0)
}
