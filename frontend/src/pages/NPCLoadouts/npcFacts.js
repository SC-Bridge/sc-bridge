// What the NPC loadouts page shows (UX overhaul plan 28). Pure.
import { toWords } from '../../lib/lootLocations'
import { formatLoadoutName } from '../../lib/npcNames'

// Tags for body and cosmetic items that aren't gear.
const HIDDEN_TAGS = new Set([
  'Char_Body', 'Char_Body(Male)', 'Char_Body(Female)',
  'Char_Accessory_Head', 'Char_Accessory_Head(Vanduul)',
  'Char_Accessory_Eyes',
])
// Item names for body parts and system items that aren't gear.
const HIDDEN_ITEM_PATTERNS = /^(Head_|Hair_|m_body_|f_body_|PU_Protos_|PU_Head_|collector_body|collector_head|collector_teeth|collector_eyes|MobiGlas|PersonalMobiGlas|Tattoo_Var_|Color_Var_|Skin_Var_|Female_Skin_Var_|Shared_Brows|FPS_Default|MineableRock_|harvestable_|invisible_|clothing_undersuit$)/i

export function isHiddenItem(item) {
  if (item.tag && HIDDEN_TAGS.has(item.tag)) return true
  return HIDDEN_ITEM_PATTERNS.test(item.item_name || '')
}

// Maker names for item prefixes that don't match a manufacturer code.
const PREFIX_OVERRIDES = { behr: 'Behring', srvl: 'Survival', sc: 'Star Citizen', female: '', pu: '' }

// A readable name for an item the game data has no name for, built from its
// internal name: "basl_undersuit_01_01_01" → "Basl Undersuit".
export function fallbackName(item) {
  const raw = item.item_name || ''
  const prefix = raw.split('_')[0].toLowerCase()
  const maker = item.manufacturer_name || PREFIX_OVERRIDES[prefix]
  let name = raw
  if (/^(outlaw|slaver|clothing|female|pu)_/i.test(name)) {
    name = name.replace(/^(outlaw|slaver|clothing|female|pu)_/i, '')
  } else if (maker && prefix.length <= 5) {
    name = name.slice(prefix.length + 1)
  }
  let display = toWords(name)
  // Trailing number runs are series and colour codes; only a colour other than 01 matters.
  display = display.replace(/(\s\d{2}){2,}$/, (m) => {
    const parts = m.trim().split(/\s+/)
    const last = parts[parts.length - 1]
    return last === '01' ? '' : ` (Variant ${last})`
  })
  display = display.replace(/\b[a-z]/g, (c) => c.toUpperCase())
  return maker && maker !== 'Unknown' ? `${maker} ${display}` : display
}

const PLACEHOLDER = /PLACEHOLDER|UNINITIALIZED/i

// The game's name for an item, or a readable one when the data has none.
// A resolved name that is only the internal name with spaces is no name.
export function itemName(item) {
  const resolved = item.resolved_name
  const unresolved = !resolved || PLACEHOLDER.test(resolved)
    || resolved.toLowerCase() === (item.item_name || '').replace(/_/g, ' ').toLowerCase()
  return unresolved ? fallbackName(item) : resolved
}

// Slot names, head to toe, then what is carried.
const SLOTS = [
  [/^Armor_Helmet$/, 'Helmet'],
  [/^Hat_ItemPort$/, 'Hat'],
  [/^Armor_Torso$/, 'Core'],
  [/^Armor_Arms$/, 'Arms'],
  [/^Armor_Legs$/, 'Legs'],
  [/^(Armor_)?Backpack$/i, 'Backpack'],
  [/^Armor_Undersuit$/, 'Undersuit'],
  [/^Clothing_Torso/, 'Torso'],
  [/^Clothing_Hands$/, 'Hands'],
  [/^Clothing_Legs$/, 'Legs'],
  [/^Clothing_Feet$/, 'Feet'],
  [/^wep_stocked/, 'Weapon'],
  [/^wep_sidearm/, 'Sidearm'],
  [/^wep_/, 'Weapon'],
  [/^(magazine_attach|magAttach)/i, 'Magazine'],
  [/^medPen_attach/, 'Medical pen'],
  [/^oxyPen_attach/, 'Oxygen pen'],
  [/^utility_attach/, 'Utility'],
  [/^grenade_attach/, 'Grenade'],
]

function slotInfo(slot) {
  const i = SLOTS.findIndex(([re]) => re.test(slot || ''))
  if (i >= 0) return { label: SLOTS[i][1], order: i }
  const words = toWords(String(slot || '').replace(/_ItemPort$/i, '').replace(/_attach_?\d*$/i, ''))
  return { label: words ? words.charAt(0).toUpperCase() + words.slice(1).toLowerCase() : 'Other', order: SLOTS.length }
}

// One loadout's gear, head to toe: [{ key, name, slot, to, render }].
// An item the game data links to the item database opens its detail page.
export function loadoutItems(loadout) {
  return (loadout?.items || [])
    .filter((i) => !isHiddenItem(i))
    .map((i, n) => {
      const { label, order } = slotInfo(i.slot || i.port_name)
      const name = itemName(i)
      const linked = i.loot_uuid && !PLACEHOLDER.test(i.resolved_name || '')
      return {
        key: `${i.id ?? n}`,
        name,
        slot: label,
        order,
        to: linked ? `/loot/${i.loot_uuid}/detail` : null,
        render: i.render || null,
      }
    })
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
}

// A loadout's title. Bundle loadouts carry a "SLoadoutAssortment." prefix
// that is the data's record type, not part of the name.
export function loadoutTitle(raw) {
  return formatLoadoutName(String(raw || '').replace(/^SLoadoutAssortment\./i, ''))
}

// Loadout categories the data uses; 'unknown' and 'body' say nothing.
const CATEGORY = {
  armor: 'Armoured', clothing: 'Clothes', weapon: 'Armed', utility: 'Utility',
  creature: 'Creature', vanduul: 'Vanduul', banu: 'Banu',
}
export function categoryLabel(category) {
  return CATEGORY[category] || null
}

const plural = (n, word) => `${Number(n).toLocaleString()} ${word}${n === 1 ? '' : 's'}`

// Faction rows for the list, filtered by name.
export function factionRows(factions, text = '') {
  const needle = text.trim().toLowerCase()
  return (factions || [])
    .filter((f) => !needle || f.name?.toLowerCase().includes(needle))
    .map((f) => ({
      key: f.code,
      label: f.name,
      to: `/npc-loadouts?faction=${encodeURIComponent(f.code)}`,
      detail: `${plural(f.loadout_count ?? 0, 'loadout')}, ${plural(f.item_count ?? 0, 'item')}`,
    }))
}

export { plural }
