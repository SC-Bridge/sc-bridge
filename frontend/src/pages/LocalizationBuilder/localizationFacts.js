import { LABEL_CATEGORIES, ENHANCEMENTS } from './constants'

// Pure rules for the Localization builder page.

const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`

export function enabledLabels(config) {
  return LABEL_CATEGORIES.filter((c) => config?.[c.key])
}

export function enabledEnhancements(config) {
  return ENHANCEMENTS.filter((e) => config?.[e.configKey])
}

// Packs switched on that still exist (a saved name can outlive its pack).
export function enabledPacks(config, packs) {
  const on = new Set(config?.enabledPacks || [])
  return (packs || []).filter((p) => on.has(p.name))
}

// Whether the download has anything in it. Mirrors what the old page allowed.
export function hasAnythingOn(config) {
  return !!config?.asopEnabled || enabledLabels(config).length > 0 || enabledEnhancements(config).length > 0
}

// What the downloaded file will contain, one line per part, in words.
export function fileSummary(config, shipCount, packs) {
  const lines = []
  if (config?.asopEnabled) {
    lines.push(shipCount > 0
      ? `${plural(shipCount, 'ship')} in your order at the ASOP terminal`
      : 'Ship order switched on, with no ships in it yet')
  }
  const labels = enabledLabels(config)
  if (labels.length > 0) {
    lines.push(`Labels on ${labels.map((l) => l.noun).join(', ')}`)
  }
  for (const e of enabledEnhancements(config)) lines.push(e.label)
  const ps = enabledPacks(config, packs)
  if (ps.length > 0) lines.push(`Community ${ps.length === 1 ? 'pack' : 'packs'}: ${ps.map((p) => p.label).join(', ')}`)
  return lines
}

// Moves one entry of a list to another place, leaving the original alone.
export function moveItem(list, from, to) {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list
  const next = [...list]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}

// Fleet ships not yet in the order, one per kind of ship.
export function shipsToAdd(fleet, orderedShips) {
  if (!fleet) return []
  const existing = new Set(orderedShips.map((s) => s.vehicleId))
  const seen = new Set()
  return fleet.filter((f) => {
    if (f.vehicle_id == null) {
      console.warn('Localization builder: fleet entry with no vehicle, left out', f)
      return false
    }
    if (existing.has(f.vehicle_id) || seen.has(f.vehicle_id)) return false
    seen.add(f.vehicle_id)
    return true
  })
}

// Ships from the whole list that match a search and are not in the order.
export function searchShips(allShips, term, orderedShips, limit = 8) {
  const q = (term || '').trim().toLowerCase()
  if (!allShips || q.length < 2) return []
  const existing = new Set(orderedShips.map((s) => s.vehicleId))
  return allShips
    .filter((s) => !existing.has(s.id) && (
      s.name?.toLowerCase().includes(q) || s.manufacturer_name?.toLowerCase().includes(q)
    ))
    .slice(0, limit)
}

// "1–50 of 4,210" for the key browser, or null when there is nothing.
export function rangeLine(offset, pageSize, total) {
  if (!total) return null
  const from = offset + 1
  const to = Math.min(offset + pageSize, total)
  return `${from.toLocaleString('en-GB')}–${to.toLocaleString('en-GB')} of ${total.toLocaleString('en-GB')}`
}

// The diff summary in words: "2 added, 1 removed, 1 changed".
export function diffCounts(diff) {
  return `${diff.added_count.toLocaleString('en-GB')} added, ${diff.removed_count.toLocaleString('en-GB')} removed, ${diff.changed_count.toLocaleString('en-GB')} changed`
}

export function countWord(n, one, many) {
  return plural(n, one, many)
}
