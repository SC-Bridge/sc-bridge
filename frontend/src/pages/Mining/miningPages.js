// What the mining detail pages show (UX overhaul plan 36): an element, a place
// and a piece of equipment. Pure. Named apart from ElementDetail.jsx and
// friends so no two imports differ only in case.
//
// Where things are: each place's own `deposits` JSON names its rock types by
// `rock_composition_uuid`; the API's separate deposit rows do not join to rock
// types. A place's quality spread is matched by name (UX plan 36, Gavin's
// call): the data has no direct link, only names such as
// UncommonShipMineable_QualityDistribution_Default and …_QualityOverride_Pyro.
import { renderUrl } from '../../lib/renders'
import {
  cleanElementName, friendlyElementName, friendlyRockType, humanizeLocationName, cleanDepositName,
  extractDepositTier, instabilityBand, qualityBandProbabilities, MOD_KEYS, MOD_LABELS, MOD_POSITIVE_IS_GOOD,
} from './miningUtils'
import { compositionRows, compositionName, elementMethod, listWords, placeKind, signedPct } from './miningList'

const usable = (v) => typeof v === 'number' && Number.isFinite(v)
const num = (v, digits = 3) => v.toLocaleString('en-US', { maximumFractionDigits: digits })
const count = (n) => n.toLocaleString('en-US')
const pct = (v) => `${Math.round(v * 100)}%`
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const sentence = (s) => capital(s.toLowerCase())

function parse(json, what) {
  if (!json) return []
  try {
    const v = JSON.parse(json)
    return Array.isArray(v) ? v : []
  } catch {
    console.warn(`[mining] ${what} is not readable, left out`)
    return []
  }
}

const byId = (list, id) => (list || []).find((x) => String(x.id) === String(id)) ?? null

// ── Element ──────────────────────────────────────────────────────────

export const findElement = (data, id) => byId(data?.elements, id)

const ELEMENT_FACTS = [
  ['optimal_window_midpoint', 'Optimal window midpoint'],
  ['optimal_window_randomness', 'Optimal window randomness'],
  ['optimal_window_thinness', 'Optimal window thinness'],
  ['explosion_multiplier', 'Explosion multiplier', (v) => `×${num(v)}`],
  ['cluster_factor', 'Cluster factor'],
]

// Each place's rock types, by uuid, with the rocks' parsed make-up.
function compositionIndex(data) {
  return new Map((data?.compositions || []).map((c) => [c.uuid, { c, els: parse(c.composition_json, `rock type ${c.name}`) }]))
}

export function elementPage(data, el) {
  const cls = (el.class_name || '').toLowerCase()
  const comps = compositionIndex(data)
  const places = []
  for (const loc of data?.locations || []) {
    let best = null
    const rocks = new Set()
    for (const dep of parse(loc.deposits, `deposits of ${loc.name}`)) {
      const hit = comps.get(dep.rock_composition_uuid)
      if (!hit) continue
      for (const part of hit.els) {
        if ((part.element || '').toLowerCase() !== cls) continue
        const share = part.max_pct ?? part.maxPct
        if (usable(share)) best = Math.max(best ?? 0, share)
        rocks.add(compositionName(hit.c, false))
      }
    }
    if (!rocks.size) continue
    places.push({
      key: String(loc.id), label: humanizeLocationName(loc.name), to: `/mining/location/${loc.id}`,
      detail: `${loc.system || 'Unknown system'}, ${placeKind(loc.location_type)}. In ${listWords([...rocks].sort())}`,
      value: best === null ? undefined : `Up to ${num(best, 1)}%`,
      best: best ?? -1,
    })
  }
  places.sort((a, b) => b.best - a.best || a.label.localeCompare(b.label))

  const to = `/mining/element/${el.id}`
  const rocks = []
  for (const r of compositionRows(data)) {
    for (const e of r.elements) {
      if (e.to !== to) continue
      rocks.push({ key: `${r.id}-${e.key}`, name: r.name, kind: r.rockType, share: e.share, chance: e.chance })
    }
  }

  const facts = []
  if (usable(el.instability)) facts.push({ label: 'Shatter risk', value: capital(instabilityBand(el.instability).risk.split(' ')[0]) })
  for (const [key, label, show = (v) => num(v)] of ELEMENT_FACTS) {
    if (usable(el[key])) facts.push({ label, value: show(el[key]) })
  }

  return {
    name: cleanElementName(el.name),
    maker: `${el.category || 'Element'}, ${elementMethod(cls).toLowerCase()}`,
    numbers: [
      usable(el.instability) && { label: 'Instability', value: count(Math.round(el.instability)) },
      usable(el.resistance) && { label: 'Resistance', value: signedPct(el.resistance) },
      { label: 'Places', value: count(places.length) },
    ].filter(Boolean),
    facts,
    places: places.map(({ best, ...p }) => p),
    rocks,
  }
}

// ── Place ────────────────────────────────────────────────────────────

export const findLocation = (data, id) => byId(data?.locations, id)

// The deposit groups that are mining; salvage and plants are left out.
const KINDS = [
  { group: 'SpaceShip_Mineables', kind: 'ship', title: 'Ship mining' },
  { group: 'GroundVehicle_Mineables', kind: 'vehicle', title: 'Vehicle mining' },
  { group: 'FPS_Mineables', kind: 'hand', title: 'Hand mining' },
]
const DIST_PREFIX = { vehicle: 'GroundMineable_', hand: 'FPSMineable_' }

// The game's quality spread for one kind of rock, matched by name: an
// override named for the rock itself (…_QualityOverride_Torite), else the
// Pyro override in Pyro, else the default. Creature, gatherable and template
// spreads never match.
export function qualityFor(dists, { kind, tier, system, guid }) {
  const prefix = kind === 'ship' ? (tier ? `${tier}ShipMineable_` : null) : DIST_PREFIX[kind]
  if (!prefix) return null
  const g = (guid || '').toLowerCase()
  const options = (dists || [])
    .filter((d) => d.name?.startsWith(prefix) && !/template/i.test(d.name))
    .map((d) => ({ d, suffix: d.name.split('_').pop().toLowerCase() }))
  const own = options.find((o) => o.suffix !== 'default' && o.suffix !== 'pyro' && g.includes(o.suffix))
  const pyro = (system || '').toLowerCase() === 'pyro' ? options.find((o) => o.suffix === 'pyro') : null
  const fallback = options.find((o) => o.suffix === 'default')
  return (own || pyro || fallback)?.d ?? null
}

function qualityTitle(kind, tier, dist) {
  const base = kind === 'ship' ? `${tier} ship rocks` : kind === 'vehicle' ? 'Vehicle deposits' : 'Hand-mined deposits'
  const suffix = dist.name.split('_').pop()
  return ['Default', 'Pyro'].includes(suffix) ? base : `${base}, ${suffix}`
}

function qualityChart(kind, tier, dist) {
  const bands = qualityBandProbabilities(dist)
  if (!bands) return null
  return {
    key: dist.name, source: dist.name, title: qualityTitle(kind, tier, dist),
    detail: `Quality from ${count(dist.min_quality)} to ${count(dist.max_quality)}`,
    bands: bands.map((b) => ({ key: b.label, label: `${count(b.min)} to ${count(b.max)}`, share: b.probability })),
  }
}

export function locationPage(data, loc) {
  const comps = compositionIndex(data)
  const presets = new Map((data?.clustering_presets || []).map((p) => [(p.name || '').toLowerCase(), p]))
  const elementIds = new Map((data?.elements || []).map((e) => [(e.class_name || '').toLowerCase(), e]))
  const deposits = parse(loc.deposits, `deposits of ${loc.name}`)

  const groups = []
  const quality = new Map()
  const shares = new Map()
  for (const { group, kind, title } of KINDS) {
    const deps = deposits.filter((d) => d.group_name === group)
    if (!deps.length) continue
    const total = deps.reduce((s, d) => s + (usable(d.relative_probability) ? d.relative_probability : 0), 0)
    const rows = new Map()
    for (const d of deps) {
      const hit = comps.get(d.rock_composition_uuid)
      const name = hit ? compositionName(hit.c, false) : cleanDepositName(d.composition_guid)
      const tier = extractDepositTier(d.composition_guid)
      const key = `${name}|${tier || ''}`
      const preset = presets.get((d.clustering_preset_guid || '').toLowerCase())
      if (!rows.has(key)) {
        rows.set(key, { key, name, rarity: tier, weight: 0, cluster: preset && usable(preset.probability_of_clustering) ? `${num(preset.probability_of_clustering, 1)}%` : null })
      }
      rows.get(key).weight += usable(d.relative_probability) ? d.relative_probability : 0
      for (const part of hit?.els || []) {
        const cls = (part.element || '').toLowerCase()
        const share = part.max_pct ?? part.maxPct
        if (cls && usable(share)) shares.set(cls, Math.max(shares.get(cls) ?? 0, share))
      }
      const dist = qualityFor(data?.quality_distributions, { kind, tier, system: loc.system, guid: d.composition_guid })
      if (dist && !quality.has(dist.name)) {
        const chart = qualityChart(kind, tier, dist)
        if (chart) quality.set(dist.name, chart)
      }
    }
    groups.push({
      key: kind, title,
      rows: [...rows.values()]
        .sort((a, b) => b.weight - a.weight || a.name.localeCompare(b.name))
        .map(({ weight, ...r }) => ({ ...r, chance: total > 0 ? pct(weight / total) : null })),
    })
  }

  const elements = [...shares.entries()]
    .map(([cls, share]) => {
      const el = elementIds.get(cls)
      return {
        key: cls, label: el ? cleanElementName(el.name) : friendlyElementName(cls),
        to: el ? `/mining/element/${el.id}` : null, value: `Up to ${num(share, 1)}%`, share,
      }
    })
    .sort((a, b) => b.share - a.share || a.label.localeCompare(b.label))
    .map(({ share, ...e }) => e)
  const rockCount = groups.reduce((s, g) => s + g.rows.length, 0)

  return {
    name: humanizeLocationName(loc.name),
    maker: `${loc.system || 'Unknown system'}, ${placeKind(loc.location_type)}`,
    numbers: [
      { label: 'Elements', value: elements.length },
      { label: 'Rock types', value: rockCount },
    ].filter((n) => n.value > 0).map((n) => ({ ...n, value: count(n.value) })),
    elements,
    groups,
    quality: [...quality.values()],
  }
}

// ── Equipment ────────────────────────────────────────────────────────

const LISTS = { laser: 'lasers', module: 'modules', gadget: 'gadgets' }
export function findEquipment(data, type, id) {
  const list = LISTS[type]
  return list ? byId(data?.[list], id) : null
}

// What a modifier does for the miner, when it helps and when it hurts. A
// modifier with no plain meaning here just says which.
const MOD_EFFECT = {
  mod_instability: ['the rock is steadier', 'the rock is less steady'],
  mod_resistance: ['the rock resists less', 'the rock resists more'],
  mod_optimal_window_size: ['a wider sweet spot', 'a narrower sweet spot'],
  mod_optimal_charge_rate: ['the sweet spot fills faster', 'the sweet spot fills slower'],
  mod_catastrophic_charge_rate: ['overcharge builds slower', 'overcharge builds faster'],
  mod_filter: ['more inert material filtered out', 'less inert material filtered out'],
}

// One row per modifier the item (or a summed loadout) has, strongest first,
// saying whether it helps or hurts the miner. Used by the rock calculator too.
export function modifierRows(item) {
  return MOD_KEYS
    .filter((k) => usable(item[k]) && Math.round(item[k] * 100) !== 0)
    .sort((a, b) => Math.abs(item[b]) - Math.abs(item[a]))
    .map((k) => {
      const v = item[k]
      const good = v > 0 ? MOD_POSITIVE_IS_GOOD[k] : !MOD_POSITIVE_IS_GOOD[k]
      const effect = MOD_EFFECT[k]?.[good ? 0 : 1]
      return { key: k, label: sentence(MOD_LABELS[k]), detail: `${good ? 'Helps' : 'Hurts'}${effect ? `: ${effect}` : ''}`, value: signedPct(v) }
    })
}

const KIND_LABEL = { laser: 'Laser', module: 'Module', gadget: 'Gadget' }

export function equipmentPage(type, item) {
  const n = (label, v, show = (x) => num(x, 1)) => (usable(v) ? { label, value: show(v) } : null)
  const metres = (v) => `${num(v, 1)} m`
  let numbers
  let facts
  if (type === 'laser') {
    numbers = [n('Mining power', item.beam_dps), n('Module slots', item.module_slots), n('Size', item.size)]
    facts = [
      { label: 'Kind', value: 'Mining laser' },
      n('Grade', item.grade),
      n('Full power out to', item.beam_full_range, metres),
      n('No power past', item.beam_zero_range, metres),
      n('Extraction power', item.extract_dps),
      n('Extraction full power out to', item.extract_full_range, metres),
      n('No extraction past', item.extract_zero_range, metres),
      n('Throttle speed', item.throttle_lerp_speed, (v) => num(v, 2)),
      n('Lowest throttle', item.throttle_minimum, pct),
      item.vehicle_built_in ? { label: 'Built into', value: item.vehicle_built_in } : null,
    ]
  } else if (type === 'module') {
    numbers = [n('Uses', item.charges), n('Size', item.size)]
    facts = [
      { label: 'Kind', value: item.type ? `${capital(item.type)} module` : 'Module' },
      n('Grade', item.grade),
      n('Lasts', item.lifetime, (v) => `${num(v, 1)} s`),
      usable(item.damage_multiplier) && item.damage_multiplier !== 1 ? { label: 'Damage multiplier', value: `×${num(item.damage_multiplier, 2)}` } : null,
    ]
  } else {
    numbers = [n('Size', item.size)]
    facts = [{ label: 'Kind', value: 'Gadget' }, n('Grade', item.grade)]
  }
  return {
    name: item.name,
    maker: item.manufacturer || null,
    kind: KIND_LABEL[type],
    src: renderUrl(item.render, 2048),
    numbers: numbers.filter(Boolean),
    facts: facts.filter(Boolean),
    modifiers: modifierRows(item),
  }
}
