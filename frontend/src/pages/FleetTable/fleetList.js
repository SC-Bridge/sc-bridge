// Pure rules for the Fleet page (UX overhaul plan 41): categories, values,
// packs, filters, sort and the to-scale line-up.

/** Bucket a row into a fleet category. Owned ships split by production status
 * (in_production folds into Concept: both are unreleased and owned); derived
 * loaner rows are their own category. */
export function rowCategory(v) {
  if (v.is_derived_loaner) return 'loaner'
  if (v.source === 'ingame') return 'ingame'
  if (v.production_status === 'flight_ready') return 'flight_ready'
  return 'concept'
}

export const CATEGORIES = [
  { key: 'all', label: 'All' },
  { key: 'flight_ready', label: 'Flight ready' },
  { key: 'concept', label: 'Concept' },
  { key: 'loaner', label: 'Loaners' },
  { key: 'ingame', label: 'In-Game' },
]

export function categoryCounts(rows) {
  const counts = { all: 0, flight_ready: 0, concept: 0, loaner: 0, ingame: 0 }
  for (const v of rows) { counts.all++; counts[rowCategory(v)]++ }
  return counts
}

/** A row's own key: loaners are derived per ship and account, owned ships have an id. */
export function rowKey(v, i = 0) {
  if (v.is_derived_loaner) return `loaner-${v.vehicle_id}-${v.rsi_account_id}`
  return v.id != null ? String(v.id) : `row-${i}`
}

const dollars = (n) => `$${Math.round(n).toLocaleString('en-US')}`

/** Whether this ship's pledge can be reclaimed for store credit. Melting
 * returns the pledge's current value, so the meltable value IS the pledge
 * value. No flag means no pledge row stands behind the ship (bought in game,
 * a promo code, added by hand); none of those can be melted. */
export const isMeltable = (v) => v.pledge_is_reclaimable === 1

/** A pledge cost string ("$290.00", "$0.00 USD", "¤15,000 UEC") as a value. In-game credits are no value. */
function parsePledgeCost(raw) {
  const none = { display: null, numeric: 0 }
  if (!raw) return none
  const str = raw.trim()
  if (str.includes('¤') || str.toUpperCase().includes('UEC')) return none
  const match = str.match(/\$\s*([\d,]+(?:\.\d+)?)/)
  if (!match) return none
  const num = parseFloat(match[1].replace(/,/g, ''))
  return num ? { display: dollars(num), numeric: num } : none
}

/** The ship's value: the pledge row's post-upgrade value first, then the pledge cost. */
export function shipValue(v) {
  if (v.current_value_cents != null && v.current_value_cents > 0) {
    const n = v.current_value_cents / 100
    return { display: dollars(n), numeric: n }
  }
  return parsePledgeCost(v.pledge_cost)
}

/** The store price, in whole dollars (vehicles.pledge_price is not in cents). */
export function msrp(v) {
  return v.pledge_price != null && v.pledge_price > 0
    ? { display: dollars(v.pledge_price), numeric: v.pledge_price }
    : { display: null, numeric: 0 }
}

/** How many ships share each pledge. */
export function packCounts(rows) {
  const counts = new Map()
  for (const v of rows) {
    if (!v.pledge_id) continue
    counts.set(v.pledge_id, (counts.get(v.pledge_id) || 0) + 1)
  }
  return counts
}

/** A pledge's name without the store's prefixes ("Package - ", "Standalone Ship - "). */
export function cleanPledgeName(name) {
  if (!name) return null
  return name
    .replace(/^Standalone\s+Ships?\s*-\s*/i, '')
    .replace(/^Package\s*-\s*/i, '')
    .replace(/^Add-Ons\s*-\s*/i, '')
    .replace(/^Combo\s*-\s*/i, '')
    .replace(/^Upgrade\s*-\s*/i, 'CCU: ')
    .trim()
}

/** The packs that hold more than one ship, as filter options by name. */
export function packOptions(rows, counts) {
  const seen = new Map()
  for (const v of rows) {
    if (!v.pledge_id || seen.has(v.pledge_id) || (counts.get(v.pledge_id) || 1) < 2) continue
    seen.set(v.pledge_id, cleanPledgeName(v.pledge_name) || `Pack ${v.pledge_id}`)
  }
  return [...seen].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label))
}

export function filterRows(rows, { category, filter, size, pack, tag }) {
  const f = filter.trim().toLowerCase()
  return rows.filter((v) =>
    (category === 'all' || rowCategory(v) === category)
    && (!f || [v.vehicle_name, v.custom_name, v.manufacturer_name, v.focus, v.pledge_name].some((t) => t?.toLowerCase().includes(f)))
    && (size === 'all' || (v.size_label || 'Unknown') === size)
    && (pack === 'all' || v.pledge_id === pack)
    && (tag === 'all' || (v.tags || []).includes(tag)))
}

const SIZE_ORDER = ['capital', 'large', 'medium', 'small', 'snub', 'vehicle']
const sizeRank = (v) => {
  const i = SIZE_ORDER.indexOf((v.size_label || '').toLowerCase())
  return i === -1 ? SIZE_ORDER.length : i
}

/** The sort choices, each a key and a direction ("pledge-desc"), as the address keeps them in ?sort and ?dir. */
export const SORT_CHOICES = [
  { value: 'vehicle_name-asc', label: 'Name, A to Z' },
  { value: 'vehicle_name-desc', label: 'Name, Z to A' },
  { value: 'size-asc', label: 'Size, biggest first' },
  { value: 'size-desc', label: 'Size, smallest first' },
  { value: 'pledge-desc', label: 'Value, highest first' },
  { value: 'pledge-asc', label: 'Value, lowest first' },
  { value: 'msrp-desc', label: 'Store price, highest first' },
  { value: 'msrp-asc', label: 'Store price, lowest first' },
  { value: 'focus-asc', label: 'Role, A to Z' },
  { value: 'pack-asc', label: 'Pack or pledge, A to Z' },
  { value: 'status-asc', label: 'Status, flight ready first' },
  { value: 'insurance-asc', label: 'Insurance, A to Z' },
]

const SORT_VALUE = {
  vehicle_name: (v) => v.vehicle_name || '',
  size: sizeRank,
  focus: (v) => v.focus || '',
  pledge: (v) => shipValue(v).numeric,
  msrp: (v) => msrp(v).numeric,
  pack: (v) => v.pledge_name || '',
  status: (v) => (v.production_status || '').toLowerCase(),
  insurance: (v) => v.insurance_type || v.insurance_label || '',
}

/** A sorted copy. Size ascending is biggest first, as the size order reads. */
export function sortRows(rows, key, dir) {
  const value = SORT_VALUE[key] || SORT_VALUE.vehicle_name
  const sign = dir === 'desc' ? -1 : 1
  return [...rows].sort((a, b) => {
    const va = value(a)
    const vb = value(b)
    const cmp = typeof va === 'string' ? va.localeCompare(vb) : va - vb
    return cmp * sign || (a.vehicle_name || '').localeCompare(b.vehicle_name || '')
  })
}

const STATUS = { flight_ready: 'Flight ready', in_production: 'In production', in_concept: 'Concept' }
export const statusLabel = (status) => (status ? STATUS[status] || status : null)

/** Insurance in words: Lifetime, "120 months", Standard; null when unknown. */
export function insuranceLabel(v) {
  if (v.is_lifetime) return 'Lifetime'
  const label = v.insurance_label
  if (!label) return null
  const lower = label.toLowerCase()
  if (lower.includes('lifetime') || lower === 'lti') return 'Lifetime'
  if (lower.includes('unknown')) return null
  const months = lower.match(/(\d+)[\s-]*month/)
  if (months) return `${months[1]} months`
  if (lower === 'standard insurance' || lower === 'standard') return 'Standard'
  return label.replace(/\s*insurance\s*/i, '').trim() || label
}

export const VIEW_KEY = 'fleetView'

/** The view: the address (?view=lineup or list) first, then the player's last choice, then the list. */
export function readView(params, store) {
  const asked = params.get('view')
  if (asked === 'lineup' || asked === 'list') return asked
  return store?.getItem(VIEW_KEY) === 'lineup' ? 'lineup' : 'list'
}

const formatLength = (m) => `${Number(m.toFixed(1))} m`

/**
 * The fleet on one scale. Each ship's real-world width is its side render's
 * width at the publisher's measured scale, or the ship's length where the
 * render was not measured; `share` is that width over the biggest ship's, so
 * every picture is drawn at the same metres per pixel, biggest first. Ships
 * with no side view or no size are listed by name instead.
 */
export function lineup(rows) {
  const realWidth = (v) => {
    const s = v.side_render
    if (!s) return 0
    return s.metres_per_pixel ? s.width * s.metres_per_pixel : (v.length || 0)
  }
  const drawable = rows.filter((v) => realWidth(v) > 0)
  const missing = rows.filter((v) => !drawable.includes(v)).map((v) => v.vehicle_name).sort((a, b) => a.localeCompare(b))
  if (missing.length) console.warn(`Fleet line-up: no side view or size for ${missing.join(', ')}`)
  const widest = Math.max(0, ...drawable.map(realWidth))
  const drawn = drawable
    .map((v, i) => ({
      key: rowKey(v, i),
      name: v.vehicle_name,
      slug: v.vehicle_slug,
      render: v.side_render,
      share: realWidth(v) / widest,
      lengthText: formatLength(v.side_render.span_m ?? v.length ?? realWidth(v)),
      width: realWidth(v),
    }))
    .sort((a, b) => b.width - a.width || a.name.localeCompare(b.name))
  return { drawn, missing }
}
