// Shared helpers for mining pages

// Re-export quality math from craftingUtils (single source of truth)
export {
  QUALITY_BANDS,
  qualityBandProbabilities,
  humanizeLocationName,
} from '../Crafting/craftingUtils'

// --- Modifier keys ---
export const MOD_KEYS = [
  'mod_instability',
  'mod_optimal_window_size',
  'mod_resistance',
  'mod_shatter_damage',
  'mod_cluster_factor',
  'mod_optimal_charge_rate',
  'mod_catastrophic_charge_rate',
  'mod_filter',
]

export const MOD_LABELS = {
  mod_instability: 'Instability',
  mod_optimal_window_size: 'Optimal Window',
  mod_resistance: 'Resistance',
  mod_shatter_damage: 'Shatter Damage',
  mod_cluster_factor: 'Cluster Factor',
  mod_optimal_charge_rate: 'Charge Rate',
  mod_catastrophic_charge_rate: 'Catastrophic Rate',
  mod_filter: 'Inert Filter',
}

// Whether a positive value for this modifier is good (true) or bad (false).
// mod_resistance is false: it scales the ROCK's resistance (× 1 + mod), so a
// negative value (Klein -45%) is the desirable one.
export const MOD_POSITIVE_IS_GOOD = {
  mod_instability: false,
  mod_optimal_window_size: true,
  mod_resistance: false,
  mod_shatter_damage: true,
  mod_cluster_factor: false,
  mod_optimal_charge_rate: true,
  mod_catastrophic_charge_rate: false,
  mod_filter: true,
}

// --- Element name cleaning ---
export function cleanElementName(name) {
  if (!name) return '--'
  return name.replace(/^Minableelement\s+(?:Fps|Ship|Groundvehicle)\s+/i, '')
}

// Convert deposit composition_guid tags to readable resource names
// e.g. "mining_asteroidcommon_iron" → "Iron"
//      "fpsmining_hadanite" → "Hadanite"
//      "groundvehiclemining_beradom" → "Beradom"
export function cleanDepositName(guid) {
  if (!guid) return '--'
  return guid
    .replace(/^(?:mining|fpsmining|groundvehiclemining|salvage|plant)_/, '')
    .replace(/^(?:asteroid|surface|fps)?(?:common|uncommon|rare|epic|legendary)_/, '')
    .replace(/^(?:asteroid|surface|fps)?/, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    || guid
}

// Extract tier from deposit composition_guid
// e.g. "mining_asteroidcommon_iron" → "Common"
//      "mining_surfacerare_gold" → "Rare"
export function extractDepositTier(guid) {
  if (!guid) return null
  const match = guid.match(/(?:asteroid|surface|fps)?(common|uncommon|rare|epic|legendary)_/i)
  if (match) return match[1].charAt(0).toUpperCase() + match[1].slice(1).toLowerCase()
  return null
}

export function friendlyElementName(className) {
  if (!className) return '--'
  return className
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

// Humanize raw CIG rock_type tokens like `asteroid_mtype`, `asteroid_ship`,
// `ground_vehicle`, `fps`, etc. Used anywhere rock_type is surfaced in UI.
const ASTEROID_TYPE_LABEL = {
  c: 'C-Type Asteroid',
  e: 'E-Type Asteroid',
  i: 'I-Type Asteroid',
  m: 'M-Type Asteroid',
  p: 'P-Type Asteroid',
  q: 'Q-Type Asteroid',
  s: 'S-Type Asteroid',
  x: 'X-Type Asteroid',
}
const ROCK_TYPE_LABEL = {
  asteroid: 'Asteroid',
  // The game's ShipMineablesAsteroid / ShipMineables families: ores a ship
  // mines in an asteroid field or on a surface (not salvage).
  asteroid_ship: 'Asteroid, ship mining',
  surface_ship: 'Surface, ship mining',
  ground_vehicle: 'Vehicle mining',
  surface: 'Surface',
  fps: 'Hand mining',
}
export function friendlyRockType(rockType) {
  if (!rockType) return '—'
  if (ROCK_TYPE_LABEL[rockType]) return ROCK_TYPE_LABEL[rockType]
  const m = rockType.match(/^asteroid_([a-z])type$/)
  if (m) return ASTEROID_TYPE_LABEL[m[1]] || 'Asteroid'
  return rockType.replace(/_/g, ' ').replace(/\b\w/g, s => s.toUpperCase())
}

// Humanise raw rock_compositions.name values like "Asteroid_CType_Aluminium",
// "AtacamiteDeposit_Copper", "EpicShipMineablesAsteroid_Ouratite",
// "TestCompositionPreset_Agricium".
// CIG's format is: <RockFamily>[Rarity][Body]_<Element>. Humaniser:
//   1. Drop internal test-artifact prefixes ("TestCompositionPreset_")
//   2. Split CamelCase + replace underscores with spaces
//   3. Translate known asteroid type tokens (CType → C-Type, etc.)
//   4. Drop trailing `_test` suffix (CIG dev tag)
export function friendlyCompositionName(raw) {
  if (!raw) return '—'
  let s = String(raw)
  // Drop dev prefixes outright
  s = s.replace(/^TestCompositionPreset_?/i, 'Test ')
  // Drop trailing _test
  s = s.replace(/_test$/i, '')
  // Expand CType → C-Type before CamelCase split so it doesn't become "C Type"
  // (an underscore counts as a word character, so \b would miss "_MType_")
  s = s.replace(/(^|[^A-Za-z])([CEIMPQSX])Type(?![a-z])/g, '$1$2-Type')
  // Insert spaces on CamelCase boundaries (AtacamiteDeposit → Atacamite Deposit)
  s = s.replace(/([a-z])([A-Z])/g, '$1 $2')
  s = s.replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
  // Underscores → spaces
  s = s.replace(/_+/g, ' ')
  s = s.replace(/\s+/g, ' ').trim()
  return s
}

// Classify a weighted instability value (0–1000 scale) into a player-facing
// danger band. Thresholds align with the existing instabilityColor cutoffs
// (400 / 700) plus a Stable/Twitchy split at 100. `barPct` is for a 0–100%
// gauge. Used by the Rock Calculator results panel so a raw "+36" reads as
// "Stable · low shatter risk" instead of an opaque number.
const INSTABILITY_BANDS = [
  { max: 100, label: 'Stable',   risk: 'low shatter risk',      text: 'text-emerald-400', dot: 'bg-emerald-400', bar: 'bg-emerald-500' },
  { max: 400, label: 'Twitchy',  risk: 'moderate shatter risk', text: 'text-yellow-400',  dot: 'bg-yellow-400',  bar: 'bg-yellow-500' },
  { max: 700, label: 'Volatile', risk: 'high shatter risk',     text: 'text-orange-400',  dot: 'bg-orange-400',  bar: 'bg-orange-500' },
  { max: Infinity, label: 'Extreme', risk: 'extreme shatter risk', text: 'text-red-400', dot: 'bg-red-400', bar: 'bg-red-500' },
]

export function instabilityBand(val) {
  const v = typeof val === 'number' ? val : 0
  const band = INSTABILITY_BANDS.find((b) => v < b.max) ?? INSTABILITY_BANDS[INSTABILITY_BANDS.length - 1]
  return { ...band, value: v, barPct: Math.max(0, Math.min(100, (v / 1000) * 100)) }
}

// --- Mining math ---

/**
 * Stack modifiers from laser + modules + gadget (additive stacking)
 */
export function computeEffectiveModifiers(laser, modules, gadget) {
  const result = {}
  for (const key of MOD_KEYS) {
    result[key] = (laser?.[key] || 0)
      + (modules || []).reduce((sum, m) => sum + (m?.[key] || 0), 0)
      + (gadget?.[key] || 0)
  }
  return result
}

// --- Ship presets for Rock Calculator ---
export const SHIP_PRESETS = [
  {
    name: 'Prospector',
    slots: [{ size: 1, label: 'S1 Laser' }],
    moduleSlots: 3,
    icon: 'ship',
  },
  {
    name: 'MOLE (Turret 1)',
    slots: [{ size: 2, label: 'S2 Laser' }],
    moduleSlots: 3,
    icon: 'ship',
  },
  {
    name: 'MOLE (All 3 Turrets)',
    slots: [
      { size: 2, label: 'Turret 1 (S2)' },
      { size: 2, label: 'Turret 2 (S2)' },
      { size: 2, label: 'Turret 3 (S2)' },
    ],
    moduleSlots: 3,
    icon: 'ship',
  },
  {
    name: 'ROC',
    slots: [{ size: 0, label: 'S0 Laser' }],
    moduleSlots: 0,
    icon: 'vehicle',
  },
  {
    name: 'FPS Multi-Tool',
    slots: [{ size: 0, label: 'S0 Laser' }],
    moduleSlots: 0,
    icon: 'fps',
  },
]

// --- Stat display labels for elements ---
export const ELEMENT_STAT_LABELS = {
  instability: 'Instability',
  resistance: 'Resistance',
  optimal_window_midpoint: 'Optimal Window',
  optimal_window_randomness: 'Window Randomness',
  optimal_window_thinness: 'Window Thinness',
  explosion_multiplier: 'Explosion Multiplier',
  cluster_factor: 'Cluster Factor',
}

// Format a modifier value as a percentage with sign
export function formatModPct(value) {
  if (value == null || Math.abs(value) < 0.0001) return '—'
  const pct = (value * 100).toFixed(0)
  return value > 0 ? `+${pct}%` : `${pct}%`
}

// Get the strongest non-zero modifier on a piece of equipment
export function getStrongestMod(item) {
  let best = null
  let bestAbs = 0
  for (const key of MOD_KEYS) {
    const val = item[key]
    if (val != null && Math.abs(val) > bestAbs) {
      best = { key, value: val }
      bestAbs = Math.abs(val)
    }
  }
  return best
}
