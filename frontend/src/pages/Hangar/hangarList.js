/**
 * Pure rules for /hangar (UX overhaul plan 42): items grouped into the
 * pledges they came in, the view in the address, matching and order.
 */
import { buildItemFilter, cleanPledgeName, formatPledgeValue } from './Hangar.helpers'

/** Items drawn at once in the item view; "Show more" adds this many again. */
export const PAGE_SIZE = 60

export const SORT_CHOICES = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'value', label: 'Highest value' },
  { value: 'name', label: 'Name' },
]

/** Pledges by default. ?view=items, and the old ?view=grid and ?view=list
 *  links, open the item view. */
export function readView(params) {
  const v = params.get('view')
  return v === 'items' || v === 'grid' || v === 'list' ? 'items' : 'pledges'
}

/**
 * One entry per pledge, in the order the pledges arrive (the API sends them
 * newest first), each with its items. An item with no pledge cannot be placed
 * and is left out with a console warning.
 */
export function groupPledges(items) {
  const byId = new Map()
  for (const it of items ?? []) {
    if (it?.pledge_id == null) {
      console.warn(`[hangar] "${it?.title}" has no pledge, left out of the pledge list`)
      continue
    }
    let p = byId.get(it.pledge_id)
    if (!p) {
      p = {
        id: it.pledge_id,
        name: it.pledge_name ?? null,
        title: cleanPledgeName(it.pledge_name) || it.title,
        date: it.pledge_date_parsed ?? null,
        valueCents: it.pledge_value_cents ?? null,
        currency: it.pledge_currency ?? null,
        reclaimable: it.pledge_is_reclaimable === 1,
        accountId: it.rsi_account_id ?? null,
        hasShip: false,
        items: [],
      }
      byId.set(it.pledge_id, p)
    }
    p.items.push(it)
    if (it.kind === 'Ship') p.hasShip = true
  }
  return [...byId.values()]
}

/** A pledge matches when any of its items does. buildItemFilter already
 *  searches each item's pledge name, so the pledge name matches too. */
export function pledgeMatches(pledge, filters) {
  return pledge.items.some(buildItemFilter(filters))
}

const byText = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })
const dateOf = (d) => d ?? ''

function sorter(sort, get) {
  switch (sort) {
    case 'oldest': return (a, b) => dateOf(get.date(a)).localeCompare(dateOf(get.date(b)))
    case 'value': return (a, b) => (get.value(b) ?? 0) - (get.value(a) ?? 0)
    case 'name': return (a, b) => byText(get.name(a) ?? '', get.name(b) ?? '')
    default: return (a, b) => dateOf(get.date(b)).localeCompare(dateOf(get.date(a)))
  }
}

const PLEDGE = { date: (p) => p.date, value: (p) => p.valueCents, name: (p) => p.title }
const ITEM = { date: (i) => i.pledge_date_parsed, value: (i) => i.pledge_value_cents, name: (i) => i.title }

/** A sorted copy; ties keep the order they came in. */
export function sortPledges(pledges, sort) {
  return [...pledges].sort(sorter(sort, PLEDGE))
}

export function sortItems(items, sort) {
  return [...items].sort(sorter(sort, ITEM))
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2024-03-12" → "12 Mar 2024"; null when the date is missing or unreadable. */
export function formatPledgeDate(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date ?? '')
  if (!m) return null
  const month = MONTHS[Number(m[2]) - 1]
  if (!month) return null
  return `${Number(m[3])} ${month} ${m[1]}`
}

const many = (n, one, other) => `${n.toLocaleString('en-US')} ${n === 1 ? one : other}`
export const itemCount = (n) => many(n, 'item', 'items')
export const pledgeCount = (n) => many(n, 'pledge', 'pledges')

/**
 * The value line for one item. Pledge mode: what its pledge cost, said as the
 * whole pledge's value when the pledge holds other items too (pledgeSize).
 * Melt mode: what reclaiming the pledge returns and what it takes with it,
 * since melting works on a whole pledge, never on one item. melt comes from
 * meltStatesFor.
 */
export function itemValueText(item, melt, isMelt, pledgeSize = 1) {
  const value = formatPledgeValue(item.pledge_value_cents)
  if (!isMelt) return value && pledgeSize > 1 ? `Part of a ${value} pledge` : value
  if (!melt || melt.state === 'locked') return "Can't be melted"
  if (!value) return null
  if (melt.costsAShip) return `${value}, melts with a ship`
  if (melt.state === 'bundled') return `${value}, melts with ${many(melt.siblings, 'other item', 'other items')}`
  return value
}

/** The line beside a closed pledge: how many items, then its value or melt. */
export function pledgeDetailText(pledge, isMelt) {
  const parts = [itemCount(pledge.items.length)]
  const value = formatPledgeValue(pledge.valueCents)
  if (isMelt) {
    if (!pledge.reclaimable) parts.push("can't be melted")
    else if (value) parts.push(`melts for ${value}`)
  } else if (value) {
    parts.push(value)
  }
  return parts.join(', ')
}
