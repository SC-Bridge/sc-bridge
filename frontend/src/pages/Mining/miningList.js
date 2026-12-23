// What /mining lists (UX overhaul plan 35). Pure. An element is found where a
// place's deposits name a rock type (rock_composition_uuid) whose make-up
// lists the element; the API's deposit rows do not join, so this goes through
// each place's own deposits list.
import { renderUrl } from '../../lib/renders'
import {
  cleanElementName, friendlyElementName, friendlyCompositionName, friendlyRockType,
  humanizeLocationName, MOD_LABELS, formatModPct, getStrongestMod,
} from './miningUtils'

export const DEFAULTS = { tab: 'ores', q: '', system: 'all', type: 'all', size: 'all', page: '1' }

export const TABS = [
  { id: 'ores', label: 'Elements' },
  { id: 'locations', label: 'Places' },
  { id: 'equipment', label: 'Equipment' },
  { id: 'calculator', label: 'Rock calculator' },
  { id: 'compositions', label: 'Rock types' },
  { id: 'refining', label: 'Refining' },
]

const PLACE_KIND = { planet: 'planet', belt: 'asteroid belt', surface: 'surface' }
export const placeKind = (t) => PLACE_KIND[t] || (t ? t.replace(/_/g, ' ') : 'place')
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const byName = (a, b) => a.name.localeCompare(b.name)

// "A", "A and B", "A, B and C".
export function listWords(words) {
  if (words.length <= 1) return words.join('')
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

export function elementMethod(className) {
  const c = (className || '').toLowerCase()
  if (c.startsWith('minableelement_fps_')) return 'Hand mining'
  if (c.startsWith('minableelement_groundvehicle_')) return 'Vehicle mining'
  return 'Ship mining'
}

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

const elementNames = (data) => new Map((data?.elements || []).map((e) => [(e.class_name || '').toLowerCase(), { id: e.id, name: cleanElementName(e.name) }]))
const nameOf = (names, cls) => names.get(cls)?.name ?? friendlyElementName(cls)

// Each place's rock types, and from them each element's share there.
function placeIndex(data) {
  const comps = new Map((data?.compositions || []).map((c) => [c.uuid, parse(c.composition_json, `rock type ${c.name}`)]))
  const byPlace = new Map()
  const byElement = new Map()
  for (const loc of data?.locations || []) {
    const shares = new Map()
    for (const dep of parse(loc.deposits, `deposits of ${loc.name}`)) {
      for (const el of comps.get(dep.rock_composition_uuid) || []) {
        const cls = (el.element || '').toLowerCase()
        if (!cls) continue
        const share = el.max_pct ?? el.maxPct ?? 0
        shares.set(cls, Math.max(shares.get(cls) ?? 0, share))
      }
    }
    byPlace.set(loc.id, shares)
    for (const cls of shares.keys()) {
      if (!byElement.has(cls)) byElement.set(cls, [])
      byElement.get(cls).push(loc)
    }
  }
  return { byPlace, byElement }
}

const pct = (v) => `${Math.round(v * 100)}%`
// Resistance is a modifier on the rock, so it keeps its sign: +50%, −40%, 0%.
export const signedPct = (v) => {
  const n = Math.round(v * 100)
  return n > 0 ? `+${n}%` : n < 0 ? `−${-n}%` : '0%'
}
const usable = (v) => typeof v === 'number' && Number.isFinite(v)

export function elementRows(data) {
  const { byElement } = placeIndex(data)
  return (data?.elements || []).map((e) => {
    const cls = (e.class_name || '').toLowerCase()
    const places = (byElement.get(cls) || []).map((l) => ({ id: l.id, name: humanizeLocationName(l.name), system: l.system })).sort(byName)
    const systems = [...new Set(places.map((p) => p.system).filter(Boolean))].sort()
    const name = cleanElementName(e.name)
    const method = elementMethod(cls)
    const where = places.length
      ? `At ${places.length} ${places.length === 1 ? 'place' : 'places'} in ${listWords(systems)}`
      : 'No known place'
    const values = [
      usable(e.instability) && { label: 'Instability', value: Math.round(e.instability).toLocaleString() },
      usable(e.resistance) && { label: 'Resistance', value: signedPct(e.resistance) },
    ].filter(Boolean)
    return {
      id: e.id, name, category: e.category || null, method, places, systems,
      item: { key: String(e.id), label: name, to: `/mining/element/${e.id}`, detail: `${e.category || 'Element'}, ${method.toLowerCase()}. ${where}`, values },
    }
  }).sort(byName)
}

const MAX_NAMED = 5
export function locationRows(data) {
  const { byPlace } = placeIndex(data)
  const names = elementNames(data)
  return (data?.locations || []).map((l) => {
    const shares = byPlace.get(l.id) || new Map()
    const elements = [...shares.entries()]
      .map(([cls, share]) => ({ name: nameOf(names, cls), share }))
      .sort((a, b) => b.share - a.share || a.name.localeCompare(b.name))
      .map((x) => x.name)
    const named = elements.length > MAX_NAMED ? [...elements.slice(0, MAX_NAMED), `${elements.length - MAX_NAMED} more`] : elements
    const holds = elements.length ? listWords(named) : 'No known elements'
    const name = humanizeLocationName(l.name)
    return {
      id: l.id, name, system: l.system || null, type: l.location_type || null, elements,
      item: { key: String(l.id), label: name, to: `/mining/location/${l.id}`, detail: `${l.system || 'Unknown system'}, ${placeKind(l.location_type)}. ${holds}` },
    }
  }).sort((a, b) => (a.system || '~').localeCompare(b.system || '~') || a.name.localeCompare(b.name))
}

const KIND_NAME = { laser: 'Laser', module: 'module', gadget: 'Gadget' }
function equipmentNote(kind, item) {
  const what = kind === 'module' ? `${capital(item.type || 'mining')} module` : KIND_NAME[kind]
  const first = item.size != null ? `${what}, size ${item.size}` : what
  const strongest = getStrongestMod(item)
  return strongest ? `${first}. ${MOD_LABELS[strongest.key]} ${formatModPct(strongest.value)}` : first
}

function equipmentNumbers(kind, item) {
  if (kind === 'laser') {
    return [
      usable(item.beam_dps) && { label: 'Mining power', value: Math.round(item.beam_dps).toLocaleString() },
      usable(item.module_slots) && { label: 'Module slots', value: item.module_slots },
    ].filter(Boolean)
  }
  if (kind === 'module') return usable(item.charges) ? [{ label: 'Uses', value: item.charges }] : []
  return []
}

export function equipmentRows(data) {
  const out = []
  for (const [kind, list] of [['laser', data?.lasers], ['module', data?.modules], ['gadget', data?.gadgets]]) {
    for (const item of [...(list || [])].sort(byName)) {
      out.push({
        key: `${kind}-${item.id}`, id: item.id, kind, to: `/mining/${kind}/${item.id}`,
        name: item.name, maker: item.manufacturer || null, size: item.size ?? null,
        src: renderUrl(item.render, 512), note: equipmentNote(kind, item), numbers: equipmentNumbers(kind, item),
      })
    }
  }
  return out
}

// The API's name is the rock's family ("Asteroid (C-Type)"), the same for
// every variant; the variant is the last part of the class name
// ("Asteroid_CType_Aluminium"). Where rocks of one kind share a name, add the
// variant unless the name already says it as a word (the family's own
// "Asteroid (C-Type)" from Asteroid_CType stays as it is).
export function compositionName(c, shared = true) {
  const name = c.name || friendlyCompositionName(c.class_name)
  const parts = (c.class_name || '').split('_')
  const variant = parts.length > 1 ? parts[parts.length - 1] : null
  const words = name.toLowerCase().replace(/-/g, '').split(/[^a-z0-9]+/)
  if (!shared || !variant || words.includes(variant.toLowerCase())) return name
  return `${name}, ${friendlyCompositionName(variant)}`
}

// Test and placeholder rock types, and salvage, are not mining.
const LEFT_OUT_ROCKS = new Set(['unknown', 'test'])
const num = (v) => String(Math.round(v * 10) / 10)
export function compositionRows(data) {
  const names = elementNames(data)
  const kept = (data?.compositions || []).filter((c) => c.rock_type
    && !LEFT_OUT_ROCKS.has(c.rock_type)
    && !(c.name || '').toLowerCase().includes('salvage')
    && !/_template$/i.test(c.class_name || ''))
  const sameName = new Map()
  for (const c of kept) {
    const k = `${c.rock_type}|${c.name}`
    sameName.set(k, (sameName.get(k) ?? 0) + 1)
  }
  return kept
    .map((c) => {
      // A rock can list one element twice (a small share at full quality and a
      // large one at lower quality): both are kept, keyed by position.
      const elements = parse(c.composition_json, `rock type ${c.name}`).filter((el) => el.element).map((el, i) => {
        const cls = el.element.toLowerCase()
        const min = el.min_pct ?? el.minPct
        const max = el.max_pct ?? el.maxPct
        const share = usable(max) ? (usable(min) && min !== max ? `${num(min)}–${num(max)}%` : `${num(max)}%`) : null
        return {
          key: String(i), name: nameOf(names, cls), to: names.has(cls) ? `/mining/element/${names.get(cls).id}` : null,
          share, chance: usable(el.probability) ? pct(el.probability) : null,
          scale: usable(el.quality_scale) ? el.quality_scale : null,
        }
      })
      // Quality scale is shown only for a rock where it is not 1 throughout.
      const scaled = elements.some((e) => e.scale !== null && e.scale !== 1)
      const shown = elements.map(({ scale, ...e }) => ({ ...e, quality: scaled && scale !== null ? `×${Math.round(scale * 100) / 100}` : null }))
      return { id: c.id, key: String(c.id), name: compositionName(c, sameName.get(`${c.rock_type}|${c.name}`) > 1), rockType: friendlyRockType(c.rock_type), elements: shown, scaled }
    })
    .sort(byName)
}

export function refiningRows(data) {
  return (data?.refining || []).map((r) => ({ key: String(r.id), id: r.id, name: r.name, speed: r.speed || null, quality: r.quality || null })).sort(byName)
}

const has = (q, ...texts) => texts.some((t) => t?.toLowerCase().includes(q))
const needle = (f) => (f.q || '').trim().toLowerCase()

export function filterElements(rows, f) {
  const q = needle(f)
  return rows
    .filter((r) => f.system === 'all' || r.systems.includes(f.system))
    .filter((r) => f.type === 'all' || r.category === f.type)
    .filter((r) => !q || has(q, r.name, r.category, r.method))
}

export function filterLocations(rows, f) {
  const q = needle(f)
  return rows
    .filter((r) => f.system === 'all' || r.system === f.system)
    .filter((r) => f.type === 'all' || r.type === f.type)
    .filter((r) => !q || has(q, r.name, ...r.elements))
}

export function filterEquipment(rows, f) {
  const q = needle(f)
  return rows
    .filter((r) => f.type === 'all' || r.kind === f.type)
    .filter((r) => f.size === 'all' || String(r.size) === f.size)
    .filter((r) => !q || has(q, r.name, r.maker))
}

export function filterCompositions(rows, f) {
  const q = needle(f)
  return rows.filter((r) => !q || has(q, r.name, r.rockType, ...r.elements.map((e) => e.name)))
}

export function filterRefining(rows, f) {
  const q = needle(f)
  return rows.filter((r) => !q || has(q, r.name, r.speed, r.quality))
}

const sortedSet = (xs) => [...new Set(xs.filter((x) => x !== null && x !== undefined && x !== ''))].sort()

export function miningOptions(data) {
  const locations = data?.locations || []
  const sizes = sortedSet([...(data?.lasers || []), ...(data?.modules || []), ...(data?.gadgets || [])].map((i) => i.size)).sort((a, b) => a - b)
  return {
    systems: [{ value: 'all', label: 'Any system' }, ...sortedSet(locations.map((l) => l.system)).map((s) => ({ value: s, label: s }))],
    categories: [{ value: 'all', label: 'Any category' }, ...sortedSet((data?.elements || []).map((e) => e.category)).map((c) => ({ value: c, label: c }))],
    locationTypes: [
      { value: 'all', label: 'Any kind of place' },
      ...sortedSet(locations.map((l) => l.location_type)).map((t) => ({ value: t, label: capital(placeKind(t)) })).sort((a, b) => a.label.localeCompare(b.label)),
    ],
    kinds: [
      { value: 'all', label: 'Any equipment' },
      { value: 'laser', label: 'Lasers' },
      { value: 'module', label: 'Modules' },
      { value: 'gadget', label: 'Gadgets' },
    ],
    sizes: [{ value: 'all', label: 'Any size' }, ...sizes.map((s) => ({ value: String(s), label: `Size ${s}` }))],
  }
}

// The option an address value names, in any case; 'all' when none does.
export function chosen(options, value) {
  const v = String(value ?? '').toLowerCase()
  return options.find((o) => o.value.toLowerCase() === v)?.value ?? 'all'
}
