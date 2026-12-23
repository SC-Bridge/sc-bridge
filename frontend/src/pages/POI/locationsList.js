// What the Locations list shows (UX overhaul plan 29). Pure.
import { friendlyLocation, friendlyFaction, getLocationGroup, isTemplateLocation, toWords } from '../../lib/lootLocations'
import { LOCATION_TREE, assignShopsToTree } from '../../lib/locationHierarchy'

export const SECTIONS = ['containers', 'shops', 'npcs']

// Location types, in the order the filter lists them.
export const LOCATION_TYPES = [
  { value: 'named', label: 'Named locations', one: 'Named location' },
  { value: 'cave', label: 'Caves', one: 'Cave' },
  { value: 'outpost', label: 'Outposts', one: 'Outpost' },
  { value: 'dc', label: 'Distribution centres', one: 'Distribution centre' },
  { value: 'facility', label: 'Facilities', one: 'Facility' },
  { value: 'contested', label: 'Contested zones', one: 'Contested zone' },
  { value: 'station', label: 'Stations', one: 'Station' },
  { value: 'derelict', label: 'Derelicts', one: 'Derelict' },
  { value: 'generic', label: 'Generic loot', one: 'Generic loot' },
]
const TYPE_ORDER = Object.fromEntries(LOCATION_TYPES.map((t, i) => [t.value, i]))
const TYPE_ONE = Object.fromEntries(LOCATION_TYPES.map((t) => [t.value, t.one]))

export const SYSTEMS = [
  { value: 'stanton', label: 'Stanton' },
  { value: 'pyro', label: 'Pyro' },
  { value: 'nyx', label: 'Nyx' },
]
const SYSTEM_LABEL = Object.fromEntries(SYSTEMS.map((s) => [s.value, s.label]))

// Stanton bodies that cave keys name ("Cave_Daymar_Rich").
const STANTON_BODIES = /^(caves\/)?Cave_(Hurston|Aberdeen|Arial|Ita|Magda|Daymar|Cellin|Yela|Lyria|Wala|Calliope|Clio|Euterpe|microTech|ArcCorp|Crusader)_/i

// The system a loot location is in, only when its key says so. Most keys are
// templates (an outpost, a station room) that spawn in any system: null.
export function locationSystem(key) {
  const k = String(key || '')
  if (/pyro/i.test(k)) return 'pyro'
  if (/nyx/i.test(k)) return 'nyx'
  if (/stanton/i.test(k) || STANTON_BODIES.test(k)) return 'stanton'
  if (/^(contestedzones\/)?ContestedZone/i.test(k)) return 'pyro'
  return null
}

const RARITY_ORDER = ['Legendary', 'Epic', 'Rare', 'Uncommon', 'Common']

// The rarest find a pool holds, or null.
export function bestRarity(rarities) {
  return RARITY_ORDER.find((r) => (rarities?.[r] || 0) > 0) || null
}

const capitalise = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

const plural = (n, word) => `${Number(n).toLocaleString()} ${word}${n === 1 ? '' : 's'}`
export { plural }

// Loot locations: [{ key, name, type, system, items, best, to }].
export function lootLocations(containers) {
  return (containers || [])
    .filter((c) => c?.key && !isTemplateLocation(c.key))
    .map((c) => ({
      key: c.key,
      name: friendlyLocation(c.key),
      type: getLocationGroup(c.key),
      system: locationSystem(c.key),
      items: c.itemCount ?? 0,
      best: bestRarity(c.rarities),
      to: `/poi/${encodeURIComponent(c.key)}`,
    }))
}

// Filter by text, type and system, then order by type and name. A location
// whose system is not known stays listed whatever system is chosen.
export function filterLocations(entries, { q = '', type = 'all', system = 'all' } = {}) {
  const needle = q.trim().toLowerCase()
  return entries
    .filter((e) => type === 'all' || e.type === type)
    .filter((e) => system === 'all' || !e.system || e.system === system)
    .filter((e) => !needle || e.name.toLowerCase().includes(needle))
    .sort((a, b) => (TYPE_ORDER[a.type] ?? 99) - (TYPE_ORDER[b.type] ?? 99) || a.name.localeCompare(b.name))
}

// The line under a location's name: "Cave in Stanton", "Outpost, any system".
export function locationPlace(entry) {
  const type = TYPE_ONE[entry.type] || 'Location'
  return entry.system ? `${type} in ${SYSTEM_LABEL[entry.system]}` : `${type}, any system`
}

export function findsNote(best) {
  return best ? `Finds up to ${best.toLowerCase()}` : null
}

// NPC factions that drop loot: [{ key, name, items, best, to }]. Each links to
// its NPC loadouts: the loot data keys NPC drops by loadout, not faction.
export function lootFactions(npcs, q = '') {
  const needle = q.trim().toLowerCase()
  return (npcs || [])
    .filter((n) => n?.key)
    .map((n) => ({
      key: n.key,
      name: n.name || capitalise(friendlyFaction(n.key)),
      items: n.itemCount ?? 0,
      best: bestRarity(n.rarities),
      to: `/npc-loadouts?faction=${encodeURIComponent(n.key)}`,
    }))
    .filter((n) => !needle || n.name.toLowerCase().includes(needle))
    .sort((a, b) => a.name.localeCompare(b.name))
}

const SHOP_TYPES = {
  item: 'Items', fps: 'Personal gear', ship_components: 'Ship components', components: 'Components',
  general: 'General', clothing: 'Clothing', weapons: 'Weapons', armor: 'Armour', refinery: 'Refinery',
  food: 'Food and drink', ships: 'Ships', commodity: 'Commodities', mining: 'Mining',
}
export function shopTypeLabel(type) {
  if (!type) return 'Shop'
  if (SHOP_TYPES[type]) return SHOP_TYPES[type]
  return capitalise(toWords(type))
}

// Every shop that stocks something, placed in its system:
// [{ key, slug, name, type, items, system, place, shop }]. A shop the
// location tree can't place keeps its own location name and no system.
export function shopRows(shops) {
  const active = (shops || []).filter((s) => !s.location_name?.includes('(Removed)') && (s.item_count || 0) > 0)
  const { tree, unmatched } = assignShopsToTree(LOCATION_TREE, active)
  const rows = []
  const seen = new Set()
  function walk(node, path) {
    const here = [...path, node.name]
    for (const shop of node.shops || []) {
      if (seen.has(shop.id)) continue
      seen.add(shop.id)
      rows.push(row(shop, here))
    }
    for (const child of node.children || []) walk(child, here)
  }
  for (const root of tree) walk(root, [])
  for (const shop of unmatched) {
    if (seen.has(shop.id)) continue
    seen.add(shop.id)
    rows.push(row(shop, shop.location_name ? [shop.location_name] : []))
  }
  return rows
}

// Location tree nodes that group places rather than name one.
const GROUP_NODE = / (Moons|Outposts|Stations|Settlements|Gateways)$|^(Gateways|Outposts|Rest Stops)$/

function row(shop, path) {
  const system = SYSTEMS.find((s) => s.label === path[0])?.value || null
  // "Stanton, Hurston, Lorville" without the grouping nodes ("Hurston Moons").
  // A shop filed under a group ("Pyro Settlements") is named by its own place.
  const parts = path.filter((p) => !GROUP_NODE.test(p))
  if (path.length > 0 && GROUP_NODE.test(path.at(-1)) && shop.location_name) parts.push(shop.location_name)
  const place = parts.join(', ')
  return {
    key: String(shop.id ?? shop.slug),
    slug: shop.slug,
    name: shop.display_name || shop.name,
    type: shop.shop_type || null,
    items: shop.item_count || 0,
    system,
    place: place || null,
    shop,
  }
}

export function filterShops(rows, { q = '', system = 'all', shopType = 'all' } = {}) {
  const needle = q.trim().toLowerCase()
  return rows
    .filter((r) => system === 'all' || r.system === system)
    .filter((r) => shopType === 'all' || r.type === shopType)
    .filter((r) => !needle || r.name?.toLowerCase().includes(needle) || r.place?.toLowerCase().includes(needle))
    // Shops with no place listed go last.
    .sort((a, b) => (!a.place - !b.place) || (a.place || '').localeCompare(b.place || '') || (a.name || '').localeCompare(b.name || ''))
}

// A shop's stock for the dialog: named items first, alphabetical; each with
// its buy and sell price when it has one, and its item page when it is a
// loot item.
export function shopStock(inventory) {
  return (inventory || [])
    .map((i, n) => ({
      key: `${i.item_uuid ?? n}-${n}`,
      name: i.resolved_name || null,
      buy: i.buy_price > 0 ? Math.round(i.buy_price) : null,
      sell: i.sell_price > 0 ? Math.round(i.sell_price) : null,
      to: i.loot_uuid ? `/loot/${i.loot_uuid}/detail` : null,
      render: i.render || null,
    }))
    .filter((i) => i.name)
    .sort((a, b) => a.name.localeCompare(b.name))
}
