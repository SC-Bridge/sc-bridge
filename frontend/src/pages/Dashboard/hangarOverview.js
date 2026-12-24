import { shipImage, readable } from '../shipDatabase'

// Pure rules for the My hangar overview (UX overhaul plan 40).

const SIZE_ORDER = ['capital', 'large', 'medium', 'small', 'snub', 'vehicle']

const sizeRank = (size) => {
  const i = SIZE_ORDER.indexOf(String(size || '').toLowerCase())
  return i === -1 ? SIZE_ORDER.length : i
}

const whole = (n) => Math.round(n || 0).toLocaleString()

export const count = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`

// "$1,200.50", "$900".
export function money(n) {
  const v = n || 0
  return `$${v.toLocaleString(undefined, Number.isInteger(v) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

// One tile per kind of ship, biggest first, then by name. Copies of one ship
// fold into one tile that says how many; a single ship with a name of its own
// says it. A ship with no page is left out and logged.
export function fleetTiles(ships) {
  const bySlug = new Map()
  for (const s of ships || []) {
    if (!s.slug) {
      console.warn(`My hangar: "${s.name}" has no ship page, left out of the tiles`)
      continue
    }
    const group = bySlug.get(s.slug)
    if (group) group.copies.push(s)
    else bySlug.set(s.slug, { ship: s, copies: [s] })
  }
  return [...bySlug.values()]
    .sort((a, b) => sizeRank(a.ship.size) - sizeRank(b.ship.size) || a.ship.name.localeCompare(b.ship.name))
    .map(({ ship, copies }) => ({
      key: ship.slug,
      to: `/ships/${ship.slug}`,
      src: shipImage(ship, null),
      name: ship.name,
      maker: ship.maker || undefined,
      note: copies.length > 1 ? `${copies.length} in your fleet` : ship.custom_name ? `Named ${ship.custom_name}` : undefined,
    }))
}

const shares = (pairs) => {
  const total = pairs.reduce((sum, [, n]) => sum + n, 0)
  return pairs.map(([key, n, label]) => ({ key, label: `${label} (${n})`, share: total > 0 ? n / total : 0 }))
}

// Sizes from capital down; any other size after them.
export function sizeShares(distribution) {
  const pairs = Object.entries(distribution || {})
    .sort(([a], [b]) => sizeRank(a) - sizeRank(b) || a.localeCompare(b))
    .map(([size, n]) => [size, n, size === 'Unknown' ? 'Unknown size' : readable(size)])
  return shares(pairs)
}

// The data has both "Transport" and "Transporter"; they are one role here
// (Gavin's call). Biggest role first.
export function roleShares(categories) {
  const counts = new Map()
  for (const [role, ships] of Object.entries(categories || {})) {
    const name = role === 'Transporter' ? 'Transport' : role
    counts.set(name, (counts.get(name) || 0) + (ships?.length || 0))
  }
  const pairs = [...counts.entries()]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .map(([role, n]) => [role, n, role])
  return shares(pairs)
}

export function overviewNumbers(overview) {
  const total = overview.total_vehicles || 0
  const min = overview.min_crew || 0
  const max = overview.max_crew || 0
  return [
    { label: 'Ships', value: total.toLocaleString() },
    { label: 'Cargo', value: whole(overview.total_cargo), unit: 'SCU' },
    { label: 'Lifetime insurance', value: `${(overview.lti_count || 0).toLocaleString()} of ${total.toLocaleString()}` },
    { label: 'Flight ready', value: `${(overview.flight_ready || 0).toLocaleString()} of ${total.toLocaleString()}` },
    { label: 'Crew to fly them all', value: min === max ? min.toLocaleString() : `${min.toLocaleString()} to ${max.toLocaleString()}` },
  ]
}
