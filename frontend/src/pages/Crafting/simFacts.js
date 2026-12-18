import { STAT_INFO, SUBTYPE_LABELS, interpolateModifier, multiplierToImprovement } from './craftingUtils'
import { CATEGORIES, blueprintName, blueprintSummary, categoryOf } from './blueprintFacts'

// Pure rules for the quality simulator and My blueprints (UX overhaul plan 25).

const fmt = (n, d = 1) => n.toLocaleString('en-US', { maximumFractionDigits: d })
const sentence = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s)

export function qualityDefaults(slots) {
  return Object.fromEntries((slots || []).map((_, i) => [i, 500]))
}

// Stats with a base value in base_stats, shown as numbers; the rest show
// as a share of the base item.
const ACTUAL = {
  weapon_damage: { field: 'damage', unit: '', decimals: 1 },
  weapon_firerate: { field: 'rounds_per_minute', unit: ' a minute', decimals: 0 },
}

function tone(improvement) {
  if (Math.abs(improvement) < 0.05) return 'same'
  return improvement > 0 ? 'better' : 'worse'
}

function changeText(key, label, improvement) {
  if (tone(improvement) === 'same') return 'No change'
  const info = STAT_INFO[key]
  const word = improvement > 0 ? (info?.goodWord || 'better') : (info?.badWord || 'worse')
  const pct = `${fmt(Math.abs(improvement), 0)}% ${word}`
  // "more damage", "less recoil kick"; "faster" reads on its own.
  return word === 'more' || word === 'less' ? `${pct} ${label.toLowerCase()}` : pct
}

// One row per stat the materials change: base, crafted and what changed.
export function simRows(bp, qualities) {
  const totals = new Map()
  ;(bp?.slots || []).forEach((slot, i) => {
    for (const mod of slot.modifiers || []) {
      const key = mod.key || mod.name
      if (!key) continue
      const entry = totals.get(key) ?? { key, name: mod.name, multiplier: 1 }
      entry.multiplier *= interpolateModifier(mod, qualities[i] ?? 0)
      totals.set(key, entry)
    }
  })
  const base = bp?.base_stats || {}
  const numeric = []
  const shares = []
  for (const { key, name, multiplier } of totals.values()) {
    if (!Number.isFinite(multiplier)) continue
    const label = sentence(STAT_INFO[key]?.label || name || key)
    const improvement = multiplierToImprovement(key, multiplier)
    const row = { key, label, description: STAT_INFO[key]?.description || null, change: changeText(key, label, improvement), tone: tone(improvement) }
    const actual = ACTUAL[key]
    const baseValue = actual ? base[actual.field] : null
    if (actual && Number.isFinite(baseValue)) {
      numeric.push({ ...row, base: `${fmt(baseValue, actual.decimals)}${actual.unit}`, crafted: `${fmt(baseValue * multiplier, actual.decimals)}${actual.unit}` })
    } else {
      shares.push({ ...row, base: '100%', crafted: `${fmt(multiplier * 100, 1)}%` })
    }
  }
  const rows = [...numeric]
  if (Number.isFinite(base.dps) && base.dps > 0 && Number.isFinite(base.damage) && Number.isFinite(base.rounds_per_minute)) {
    const dmg = totals.get('weapon_damage')?.multiplier ?? 1
    const rpm = totals.get('weapon_firerate')?.multiplier ?? 1
    const crafted = (base.damage * dmg * base.rounds_per_minute * rpm) / 60
    const improvement = (crafted / base.dps - 1) * 100
    const t = tone(improvement)
    rows.push({
      key: 'dps',
      label: 'DPS',
      description: 'Damage a second, from damage and fire rate',
      base: fmt(base.dps, 1),
      crafted: fmt(crafted, 1),
      change: t === 'same' ? 'No change' : `${fmt(Math.abs(improvement), 0)}% ${improvement > 0 ? 'more' : 'less'}`,
      tone: t,
    })
  }
  return [...rows, ...shares]
}

// Stats crafting leaves alone, as FactList rows.
export function fixedFacts(s) {
  if (!s) return []
  const num = (v, unit = '') => (Number.isFinite(v) ? `${fmt(v)}${unit}` : null)
  const spread = Number.isFinite(s.spread_min) && Number.isFinite(s.spread_max) ? `${fmt(s.spread_min)} to ${fmt(s.spread_max)}` : null
  return [
    { label: 'Spread', value: spread },
    { label: 'Effective range', value: num(s.effective_range, ' m') },
    { label: 'Projectile speed', value: num(s.projectile_speed, ' m/s') },
    { label: 'Magazine', value: num(s.ammo_capacity, ' rounds') },
    { label: 'Damage type', value: s.damage_type || null },
    { label: 'Fire modes', value: s.fire_modes || null },
  ].filter((f) => f.value)
}

export function isSimulatable(bp) {
  return !!bp?.slots?.some((s) => s.modifiers?.length > 0)
}

export function simCounts(blueprints) {
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c.id, 0]))
  for (const bp of blueprints || []) {
    const c = categoryOf(bp)
    if (c in counts && isSimulatable(bp)) counts[c] += 1
  }
  return counts
}

// The blueprints to choose from, as LinkList rows.
export function simChoices(blueprints, category, q) {
  const tokens = (q || '').toLowerCase().split(/\s+/).filter(Boolean)
  return (blueprints || [])
    .filter((bp) => isSimulatable(bp) && categoryOf(bp) === category)
    .filter((bp) => {
      const hay = `${blueprintName(bp)} ${bp.sub_type || ''} ${SUBTYPE_LABELS[bp.sub_type] || ''}`.toLowerCase()
      return tokens.every((t) => hay.includes(t))
    })
    .sort((a, b) => blueprintName(a).localeCompare(blueprintName(b)))
    .map((bp) => ({ key: String(bp.id), label: blueprintName(bp), detail: blueprintSummary(bp), to: `/crafting/sim?type=${category}&bp=${bp.id}` }))
}

// ── My blueprints ──

const KIND = { weapons: 'Weapon', armour: 'Armour', ammo: 'Ammo' }

export function savedName(item) {
  if (item.item_name) return item.item_name
  if (item.blueprint_name) return item.blueprint_name
  if (!item.tag) return 'Unknown blueprint'
  const s = item.tag.replace(/^BP_CRAFT_/i, '').replace(/_/g, ' ').toLowerCase()
  return s.replace(/\b\w/g, (c) => c.toUpperCase())
}

export function savedSummary(item) {
  const kind = KIND[item.type]
  if (!kind) return null
  const sub = SUBTYPE_LABELS[item.sub_type]
  if (!sub) return kind
  return `${kind}, ${sub === sub.toUpperCase() ? sub : sub.toLowerCase()}`
}

const buildCount = (i) => i.build_count ?? i.builds?.length ?? 0
const hasSim = (i) => !!i.has_quality_config || buildCount(i) > 0

export function savedCounts(items) {
  const list = items || []
  return {
    all: list.length,
    owned: list.filter((i) => i.is_owned).length,
    wishlist: list.filter((i) => i.is_wishlist).length,
    builds: list.reduce((n, i) => n + buildCount(i), 0),
    sim: list.filter(hasSim).length,
  }
}

export function filterSaved(items, show) {
  const list = items || []
  if (show === 'owned') return list.filter((i) => i.is_owned)
  if (show === 'wishlist') return list.filter((i) => i.is_wishlist)
  if (show === 'sim') return list.filter(hasSim)
  return list
}

export function readShow(param) {
  return ['owned', 'wishlist', 'sim'].includes(param) ? param : 'all'
}
