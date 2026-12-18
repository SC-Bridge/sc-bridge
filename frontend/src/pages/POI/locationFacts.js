// What a location's page, a shop's page and a place's list show (UX overhaul
// plan 30). Pure.
import { CATEGORY_ORDER, RARITY_ORDER, effectiveCategory, humanizeRawDisplayName } from '../../lib/lootDisplay'
import { CATEGORY_NAMES } from '../LootDB/itemFinder'
import { shopTypeLabel, plural, lootLocations, locationPlace } from './locationsList'
import { friendlyLocation } from '../../lib/lootLocations'

const capitalise = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)
const words = (s) => String(s).replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
const poiPath = (slug) => `/poi/${encodeURIComponent(slug)}`
const auec = (n) => `${Math.round(n).toLocaleString()} aUEC`

// Locations, then the parents from the system down, then the place itself.
export function locationCrumbs(location) {
  const parents = [...(location.hierarchy || [])].reverse()
  return [
    { label: 'Locations', to: '/poi' },
    ...parents.map((p) => ({ label: p.name, to: poiPath(p.slug) })),
    { label: location.name },
  ]
}

// The kind of place in words, or null when the data doesn't say.
export function locationKind(type) {
  if (!type || type === 'unknown') return null
  return capitalise(words(type))
}

// "CousinCrows Orison" → "Cousin Crows Orison".
function shopName(raw) {
  return String(raw)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
}

// A section the server could not read comes back empty and partial.
const failed = (envelope) => Boolean(envelope?.partial) && !(envelope?.count > 0)

// Shops here, each linking to its page. { rows, failed? }
export function shopLinks(envelope) {
  if (failed(envelope)) return { rows: [], failed: true }
  const rows = (envelope?.data || []).filter((s) => s?.name).map((s) => {
    const priced = s.has_uex_data && s.item_count > 0
    const range = priced && s.min_price != null && s.max_price != null && s.min_price !== s.max_price
      ? `${Math.round(s.min_price).toLocaleString()}–${auec(s.max_price)}`
      : null
    return {
      key: String(s.id ?? s.slug ?? s.name),
      label: shopName(s.name),
      to: `/poi/shop/${encodeURIComponent(s.slug || s.name)}`,
      detail: `${shopTypeLabel(s.shop_type)} shop, ${priced ? plural(s.item_count, 'item') : 'no prices recorded yet'}`,
      value: range,
    }
  })
  return { rows }
}

// The placeholders the game fills in at play time that a title can do
// without: the rank prefix, the cargo grade and the bounty target's name.
const PLACEHOLDERS = [
  [/^\{ReputationRank\}\s*Rank\s*-\s*/, ''],
  [/\{CargoGradeToken\}\s*/g, ''],
  [/\s*(?::|\bFor)\s*\{TargetName\}/g, ''],
]
// "Direct Cargo Haul" → "Direct cargo haul"; "(HRT)" stays.
const sentence = (s) => s.split(' ').map((w, i) => (i > 0 && /^[A-Z][a-z]+$/.test(w) ? w.toLowerCase() : w)).join(' ')

// A mission's title for people, or null when it has none: a title the game
// never filled in is its localisation key ("{DataHeistTitle_VH}"), and a
// placeholder this page doesn't know can't be shown.
function missionTitle(raw) {
  const title = raw?.trim()
  if (!title || /^\{[^}]*\}$/.test(title) || title.startsWith('@')) return null
  if (!title.includes('{')) return capitalise(title)
  let tidy = title
  for (const [find, put] of PLACEHOLDERS) tidy = tidy.replace(find, put)
  tidy = tidy.replace(/\s+/g, ' ').trim()
  if (!tidy || tidy.includes('{')) return null
  return capitalise(sentence(tidy))
}

// A mission's kind in words. The data mixes plain words, file-name stems
// ("missiontype.delivery") and run-together ones ("bountyhunter").
const MISSION_KINDS = { bountyhunter: 'Bounty hunter', servicebeacon: 'Service beacon', ecn: 'ECN' }
function missionKind(raw) {
  if (!raw) return null
  const key = String(raw).toLowerCase().replace(/^missiontype\./, '')
  if (MISSION_KINDS[key]) return MISSION_KINDS[key]
  const hauling = key.match(/^hauling_(\w+)$/)
  if (hauling) return `${capitalise(hauling[1])} hauling`
  return capitalise(words(key))
}

// Missions here, each linking to the missions list searched for it. Missions
// with no readable name are counted, not shown. { rows, unnamed, failed? }
export function missionLinks(envelope) {
  if (failed(envelope)) return { rows: [], unnamed: 0, failed: true }
  const rows = []
  const seen = new Set()
  let unnamed = 0
  for (const m of envelope?.data || []) {
    const label = missionTitle(m.title)
    if (!label) {
      unnamed++
      continue
    }
    const value = m.is_dynamic_reward ? 'Pay varies' : m.reward_amount > 0 ? auec(m.reward_amount) : null
    const id = `${label.toLowerCase()}|${value}`
    if (seen.has(id)) continue
    seen.add(id)
    const kind = missionKind(m.category)
    const detail = m.likely ? [kind, 'placed here by its region'].filter(Boolean).join(', ') : kind
    rows.push({
      key: String(m.id),
      label,
      to: `/missions?q=${encodeURIComponent(m.title)}`,
      detail: capitalise(detail) || null,
      value,
    })
  }
  return { rows, unnamed }
}

// Places inside or near a location.
export function placeLinks(places) {
  return (places || []).filter((p) => p?.slug && p?.name).map((p) => ({
    key: String(p.id ?? p.slug),
    label: p.name,
    to: poiPath(p.slug),
    detail: p.has_activity ? 'Shops, missions or loot recorded' : null,
  }))
}

// A chance as a percentage, with more places the smaller it is. null when it
// can't be shown.
export function odds(p) {
  if (p == null || Number.isNaN(p)) return null
  const v = p * 100
  if (v >= 10) return `${v.toFixed(0)}%`
  if (v >= 1) return `${v.toFixed(1)}%`
  return `${v.toFixed(2)}%`
}

const kindOptions = (present) =>
  CATEGORY_ORDER.filter((c) => present.has(c)).map((value) => ({ value, label: CATEGORY_NAMES[value] || capitalise(words(value)) }))

// One loot item as a row, or null when it can't be shown. Also records its
// kind and quality in the sets the filters are built from.
function lootItem(item, perRoll, perContainer, seen) {
  if (!item?.uuid || !item.name) return null
  const kind = effectiveCategory(item) || 'unknown'
  const quality = item.rarity && item.rarity !== 'N/A' ? item.rarity : null
  seen.kinds.add(kind)
  if (quality) seen.qualities.add(quality)
  return {
    key: item.uuid,
    name: humanizeRawDisplayName(item.name),
    to: `/loot/${item.uuid}/detail`,
    render: item.render || null,
    quality,
    kind,
    perRoll: odds(perRoll),
    perContainer: odds(perContainer),
  }
}

function matches(row, { q = '', kind = 'all', quality = 'all' }) {
  const needle = q.trim().toLowerCase()
  if (kind !== 'all' && row.kind !== kind) return false
  if (quality !== 'all' && row.quality !== quality) return false
  return !needle || row.name.toLowerCase().includes(needle)
}

// Pools with their rows filtered, plus the counts and filter options.
function filtered(rawPools, seen, filters) {
  let total = 0
  let shown = 0
  const pools = rawPools.map((pool) => {
    total += pool.items.length
    const items = pool.items.filter((r) => matches(r, filters)).map(({ kind, ...r }) => r)
    shown += items.length
    return { ...pool, items }
  })
  return {
    pools: pools.filter((p) => p.items.length > 0),
    total,
    shown,
    kinds: kindOptions(seen.kinds),
    qualities: RARITY_ORDER.filter((x) => seen.qualities.has(x)).concat([...seen.qualities].filter((x) => !RARITY_ORDER.includes(x))),
  }
}

// Loot pools here, filtered. { pools, total, shown, kinds, qualities, failed? }
// Each pool: { key, title, detail, items: [{ key, name, to, render, quality, perRoll, perContainer }] }.
export function lootPools(envelope, filters = {}) {
  if (failed(envelope)) return { pools: [], total: 0, shown: 0, kinds: [], qualities: [], failed: true }
  const seen = { kinds: new Set(), qualities: new Set() }
  const raw = (envelope?.data || []).map((pool) => {
    const table = String(pool.loot_table || '').replace(/^LootTable\./, '')
    return {
      key: `${pool.loot_table}:${pool.container_type}`,
      title: pool.container_type || capitalise(words(table)) || 'Container',
      detail: `${plural(pool.rolls ?? 1, 'roll')} per container`,
      items: (pool.items || []).map((i) => lootItem(i, i.per_roll, i.per_container_odds, seen)).filter(Boolean),
    }
  })
  return filtered(raw, seen, filters)
}

// The loot of a place that is not on the star map (a cave, an outpost), from
// the loot data: one list, each item once, with its chance per container.
// Same shape as lootPools.
export function containerLoot(items, filters = {}) {
  const seen = { kinds: new Set(), qualities: new Set() }
  const once = new Set()
  const rows = []
  for (const i of items || []) {
    if (!i?.uuid || once.has(i.uuid)) continue
    once.add(i.uuid)
    const row = lootItem(i, null, i.perContainer, seen)
    if (row) rows.push(row)
  }
  const order = (k) => (CATEGORY_ORDER.indexOf(k) === -1 ? CATEGORY_ORDER.length : CATEGORY_ORDER.indexOf(k))
  rows.sort((a, b) => order(a.kind) - order(b.kind) || a.name.localeCompare(b.name))
  return filtered([{ key: 'containers', title: 'In containers here', detail: null, items: rows }], seen, filters)
}

// The name and kind of a place known only by its loot key.
export function lootOnlyPlace(key) {
  const entry = lootLocations([{ key }])[0]
  if (entry) return { name: entry.name, kind: locationPlace(entry) }
  return { name: friendlyLocation(key), kind: null }
}

// A shop's stock from the shop location endpoint, filtered. { rows, kinds }.
// An item links to its item page when it is in the loot data (its kind is
// known).
export function shopPageStock(items, { q = '', kind = 'all' } = {}) {
  const needle = q.trim().toLowerCase()
  const present = new Set()
  const rows = []
  ;(items || []).forEach((i, n) => {
    if (!i?.name) return
    const k = effectiveCategory(i) || 'unknown'
    present.add(k)
    if (kind !== 'all' && k !== kind) return
    if (needle && !i.name.toLowerCase().includes(needle)) return
    rows.push({
      key: `${i.uuid ?? n}-${n}`,
      name: i.name,
      buy: i.buyPrice > 0 ? Math.round(i.buyPrice) : null,
      sell: i.sellPrice > 0 ? Math.round(i.sellPrice) : null,
      to: i.uuid && k !== 'unknown' ? `/loot/${i.uuid}/detail` : null,
      render: i.render || null,
    })
  })
  rows.sort((a, b) => a.name.localeCompare(b.name))
  return { rows, kinds: kindOptions(present) }
}
