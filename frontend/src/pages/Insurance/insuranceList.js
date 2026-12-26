// Pure rules for /insurance (UX overhaul plan 44): rows from the
// insurance_summary in the /api/analysis answer, the cover in words, cost and
// date, filters kept in the address and the three groups.

export const KINDS = ['lifetime', 'limited', 'unknown']

export const GROUP_TITLE = {
  lifetime: 'Lifetime insurance',
  limited: 'Limited insurance',
  unknown: 'Insurance not known',
}

// The address keeps the old page's values: ?lti=lti|nonlti (plus unknown).
const KIND_PARAM = { lti: 'lifetime', nonlti: 'limited', unknown: 'unknown' }
export const PARAM_FOR_KIND = { lifetime: 'lti', limited: 'nonlti', unknown: 'unknown' }
const WARBOND = new Set(['warbond', 'nonwarbond'])

export function kindOf(ship) {
  if (ship.is_lifetime) return 'lifetime'
  if (ship.insurance_label || ship.duration_months) return 'limited'
  return 'unknown'
}

export function insuranceText(ship) {
  if (ship.is_lifetime) return 'Lifetime'
  const months = Number(ship.duration_months)
  if (months > 0) return `${months} ${months === 1 ? 'month' : 'months'}`
  if (ship.insurance_label) return ship.insurance_label
  return 'Not known'
}

/**
 * What the pledge cost: { dollars } for a dollar price, { text } for a gift
 * or an in-game purchase, null when the cost is missing or unreadable.
 */
export function costText(raw) {
  if (!raw) return null
  const s = String(raw).trim()
  if (s.includes('¤') || s.toUpperCase().includes('UEC')) return { text: 'Paid in UEC' }
  const m = s.match(/\$\s*([\d,]+(?:\.\d+)?)/)
  if (!m) return null
  const n = Math.round(parseFloat(m[1].replace(/,/g, '')))
  if (!n) return { text: 'Gift' }
  return { dollars: n }
}

const DATE_FORMAT = { day: 'numeric', month: 'short', year: 'numeric' }

/** "2019-11-22" or "November 22, 2019" → "22 Nov 2019"; null when unreadable. */
export function dateText(raw) {
  if (!raw) return null
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw)
  if (iso) {
    const d = new Date(Date.UTC(+iso[1], +iso[2] - 1, +iso[3]))
    return d.toLocaleDateString('en-GB', { ...DATE_FORMAT, timeZone: 'UTC' })
  }
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('en-GB', DATE_FORMAT)
}

/** Every insured ship in one list, each tagged with its kind and a key. */
export function shipRows(summary) {
  const lists = [summary?.lti_ships, summary?.non_lti_ships, summary?.unknown_ships]
  const rows = []
  lists.forEach((list, li) => {
    ;(list ?? []).forEach((ship, i) => {
      if (!ship?.ship_name) {
        console.warn('[insurance] left out a row with no ship name', ship)
        return
      }
      rows.push({ ...ship, kind: kindOf(ship), key: `${li}-${i}` })
    })
  })
  return rows
}

export function readFilters(params) {
  const warbond = params.get('warbond')
  return {
    kind: KIND_PARAM[params.get('lti')] ?? 'all',
    warbond: WARBOND.has(warbond) ? warbond : 'all',
    q: params.get('q') ?? '',
  }
}

export function matches(row, { kind, warbond, q }) {
  if (kind !== 'all' && row.kind !== kind) return false
  if (warbond === 'warbond' && !row.warbond) return false
  if (warbond === 'nonwarbond' && row.warbond) return false
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  return [row.ship_name, row.custom_name, row.pledge_name].some((v) => v && v.toLowerCase().includes(needle))
}

const byName = (a, b) => a.ship_name.localeCompare(b.ship_name)
const months = (s) => (Number(s.duration_months) > 0 ? Number(s.duration_months) : Infinity)

/** The three groups in order, empty ones left out. Limited: shortest cover first. */
export function groupShips(rows) {
  return KINDS.map((kind) => {
    const ships = rows.filter((r) => r.kind === kind)
    ships.sort(kind === 'limited' ? (a, b) => months(a) - months(b) || byName(a, b) : byName)
    return { kind, title: GROUP_TITLE[kind], ships }
  }).filter((g) => g.ships.length > 0)
}

export const shipCount = (n) => `${n.toLocaleString('en-US')} ${n === 1 ? 'ship' : 'ships'}`
