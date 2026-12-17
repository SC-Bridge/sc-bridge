// Pure helpers for the ship detail page (UX overhaul plan 16): the picture,
// the key numbers and the fact lists. A value the ship does not have comes
// back as null, so FactList and KeyNumbers leave it out.

import { renderUrl } from '../../lib/renders'
import { hullTotal } from '../../lib/hullHp'
import { readable } from '../shipDatabase'

const absolute = (url) => (url?.startsWith('http') ? url : null)
const n = (v) => (v == null ? null : v.toLocaleString(undefined, { maximumFractionDigits: 2 }))
const withUnit = (v, unit) => (v == null ? null : `${n(v)} ${unit}`)
const positive = (v) => (v > 0 ? v : null)

// The large picture: the 2048 render, else the largest absolute RSI image.
export function heroImage(ship) {
  if (ship.render) return renderUrl(ship.render, 2048)
  return absolute(ship.image_url_large) || absolute(ship.image_url_medium) || absolute(ship.image_url) || null
}

export function crewText(ship) {
  const { crew_min: lo, crew_max: hi } = ship
  if (lo == null && hi == null) return null
  if (lo == null || hi == null || lo === hi) return String(lo ?? hi)
  return `${lo}–${hi}`
}

// The numbers above the fold: cargo, speed, crew and the price to get it.
export function keyNumbers(ship) {
  const numbers = [
    { label: 'Cargo', value: ship.cargo == null ? null : n(ship.cargo), unit: 'SCU' },
    { label: 'SCM speed', value: positive(ship.speed_scm) == null ? null : n(ship.speed_scm), unit: 'm/s' },
    { label: 'Crew', value: crewText(ship) },
  ]
  if (ship.pledge_price > 0) numbers.push({ label: 'Pledge', value: `$${n(ship.pledge_price)}` })
  else if (ship.price_auec > 0) numbers.push({ label: 'In game', value: n(ship.price_auec), unit: 'aUEC' })
  return numbers
}

function dimensions(ship) {
  if (!ship.length && !ship.beam && !ship.height) return null
  return `${n(ship.length) ?? '?'} × ${n(ship.beam) ?? '?'} × ${n(ship.height) ?? '?'} m`
}

// Size, crew and status already sit in the summary above the tabs.
export function overviewFacts(ship) {
  return [
    { label: 'Role', value: ship.focus || null },
    { label: 'Classification', value: ship.classification ? readable(ship.classification) : null },
    { label: 'Dimensions (L × B × H)', value: dimensions(ship) },
    { label: 'Mass', value: positive(ship.mass) == null ? null : withUnit(ship.mass, 'kg') },
    { label: 'Hull HP', value: n(hullTotal(ship)) },
  ]
}

const QUEST = new Set(['ingame_quest', 'ingame_cz'])

export function priceFacts(ship) {
  return [
    { label: 'Pledge store', value: ship.pledge_price > 0 ? `$${n(ship.pledge_price)} USD` : null },
    { label: 'In game', value: ship.price_auec > 0 ? withUnit(ship.price_auec, 'aUEC') : null },
    { label: 'Source', value: QUEST.has(ship.acquisition_type) ? 'Quest reward' : null },
    { label: 'How to get it', value: ship.acquisition_type ? readable(ship.acquisition_type) : null },
    { label: 'From', value: ship.acquisition_source_name || null },
  ]
}

function rotation(ship) {
  const { angular_velocity_pitch: p, angular_velocity_yaw: y, angular_velocity_roll: r } = ship
  if (p == null && y == null && r == null) return null
  return `${p ?? '–'} / ${y ?? '–'} / ${r ?? '–'} °/s`
}

function crossSection(ship) {
  if (ship.cross_section_x == null) return null
  return `${n(ship.cross_section_x)} × ${n(ship.cross_section_y)} × ${n(ship.cross_section_z)} m`
}

const fixed2 = (v) => (v == null ? null : v.toFixed(2))

// Performance in groups; a group with no facts is left out by FactList.
export function performanceGroups(ship) {
  return [
    { title: 'Speed', items: [
      { label: 'SCM speed', value: positive(ship.speed_scm) == null ? null : withUnit(ship.speed_scm, 'm/s') },
      { label: 'SCM boost back', value: positive(ship.boost_speed_back) == null ? null : withUnit(ship.boost_speed_back, 'm/s') },
      { label: 'Max speed', value: positive(ship.speed_max) == null ? null : withUnit(ship.speed_max, 'm/s') },
    ] },
    { title: 'Manoeuvring', items: [{ label: 'Pitch / yaw / roll', value: rotation(ship) }] },
    { title: 'Propulsion', items: [
      { label: 'Hydrogen fuel', value: withUnit(ship.fuel_capacity_hydrogen, 'SCU') },
      { label: 'Quantum fuel', value: withUnit(ship.fuel_capacity_quantum, 'SCU') },
      { label: 'Main thrusters', value: ship.thruster_count_main == null ? null : String(ship.thruster_count_main) },
      { label: 'Manoeuvring thrusters', value: ship.thruster_count_maneuvering == null ? null : String(ship.thruster_count_maneuvering) },
    ] },
    { title: 'Signatures', items: [
      { label: 'IR signature', value: fixed2(ship.ir_signature) },
      { label: 'EM signature', value: fixed2(ship.em_signature) },
      { label: 'Cross-section (X × Y × Z)', value: crossSection(ship) },
    ] },
    { title: 'Insurance claim', items: [
      { label: 'Standard claim', value: withUnit(ship.claim_time, 'min') },
      { label: 'Expedited claim', value: withUnit(ship.expedited_claim_time, 'min') },
      { label: 'Expedite cost', value: withUnit(ship.expedited_claim_cost, 'aUEC') },
    ] },
  ]
}

const present = (v) => v !== undefined && v !== null && v !== ''

export const hasFacts = (groups) => groups.some((g) => g.items.some((i) => present(i.value)))
