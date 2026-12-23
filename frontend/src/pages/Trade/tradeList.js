// What /trade shows (UX overhaul plan 34). Pure. One row per commodity with
// its best buy (lowest) and best sell (highest); ?commodity=slug opens its
// prices at every place.
import { placeLink } from '../Shops/shopsList'

export const DEFAULTS = { q: '', cat: 'all', loc: 'all', trade: 'all', unpriced: '', commodity: '' }

export const TRADE_OPTIONS = [
  { value: 'all', label: 'Buy or sell' },
  { value: 'buy', label: 'Can buy' },
  { value: 'sell', label: 'Can sell' },
]

const CATEGORY_LABELS = {
  agriculturalsupplies: 'Agricultural supplies',
  consumergoods: 'Consumer goods',
  medicalsupplies: 'Medical supplies',
  mixedmining: 'Mixed mining',
  non_metals: 'Non-metals',
  processedgoods: 'Processed goods',
  manmade: 'Man-made',
}

export function categoryLabel(category) {
  if (!category) return 'Commodity'
  if (CATEGORY_LABELS[category]) return CATEGORY_LABELS[category]
  const words = category.replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

// "Agricultural Supply" under "Agricultural supplies" says nothing new.
const stem = (t) => t.toLowerCase().replace(/[^a-z]/g, '').replace(/(ies|y|s)$/, '')
const typeLabel = (type, catLabel) => (type && stem(type) !== stem(catLabel) ? type : null)

const usable = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0

export function priceText(v) {
  if (!usable(v)) return null
  return `${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} aUEC`
}

const count = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v).toLocaleString() : null)

function listingRow(l) {
  const place = l.location_label || l.shop_display_name || null
  return {
    place,
    placeTo: placeLink(l.location_label),
    shop: l.shop_display_name || l.shop_name || null,
    buy: usable(l.buy_price) ? l.buy_price : null,
    sell: usable(l.sell_price) ? l.sell_price : null,
    stock: l.base_inventory,
    max: l.max_inventory,
  }
}

function best(listings, side, better) {
  return listings.reduce((b, l) => (l[side] != null && (!b || better(l[side], b.price)) ? { price: l[side], place: l.place } : b), null)
}

// Every commodity with a name, by name. Listings without a price are left out.
export function commodityRows(data) {
  const rows = []
  for (const c of data?.commodities || []) {
    if (!c.name) {
      console.warn('[trade] commodity without a name left out', c.id ?? c.slug)
      continue
    }
    const listings = (c.listings || [])
      .map(listingRow)
      .filter((l) => l.buy != null || l.sell != null)
      .sort((a, b) => (a.buy ?? Infinity) - (b.buy ?? Infinity) || (b.sell ?? 0) - (a.sell ?? 0) || (a.place || '').localeCompare(b.place || ''))
    rows.push({
      slug: c.slug,
      name: c.name,
      category: c.category || null,
      categoryLabel: categoryLabel(c.category),
      type: typeLabel(c.type_name, categoryLabel(c.category)),
      typeName: c.type_name || null,
      subtype: c.subtype_name || null,
      raw: c.is_raw === 1,
      scu: usable(c.scu_per_unit) ? c.scu_per_unit : null,
      description: c.description || null,
      listings,
      priced: listings.length > 0,
      bestBuy: best(listings, 'buy', (a, b) => a < b),
      bestSell: best(listings, 'sell', (a, b) => a > b),
    })
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name))
}

export function filterTrade(rows, f) {
  const needle = (f.q || '').trim().toLowerCase()
  return rows
    .filter((r) => f.unpriced === '1' || r.priced)
    .filter((r) => !f.cat || f.cat === 'all' || r.category === f.cat)
    .filter((r) => !f.loc || f.loc === 'all' || r.listings.some((l) => l.place === f.loc))
    .filter((r) => f.trade !== 'buy' || r.bestBuy)
    .filter((r) => f.trade !== 'sell' || r.bestSell)
    .filter((r) => !needle || [r.name, r.categoryLabel, r.category, r.typeName, r.subtype].some((t) => t?.toLowerCase().includes(needle)))
}

export function tradeFilterOptions(rows, locations) {
  const categories = [...new Map(rows.filter((r) => r.category).map((r) => [r.category, r.categoryLabel])).entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label))
  const places = [...new Set(locations || [])].filter(Boolean).sort((a, b) => a.localeCompare(b))
  return {
    categories: [{ value: 'all', label: 'Any category' }, ...categories],
    places: [{ value: 'all', label: 'Any place' }, ...places.map((p) => ({ value: p, label: p }))],
  }
}

// One commodity as a LinkList row: best buy and best sell on the right.
export function listItem(r, to) {
  return {
    key: r.slug,
    label: r.name,
    to,
    detail: r.raw ? `${r.categoryLabel}, raw` : r.categoryLabel,
    values: [
      { label: 'Buy', value: priceText(r.bestBuy?.price) ?? 'No price' },
      { label: 'Sell', value: priceText(r.bestSell?.price) ?? 'No price' },
    ],
  }
}

// The address that opens (slug) or closes (null) a commodity, keeping the filters.
export function commodityLink(params, slug) {
  const next = new URLSearchParams(params)
  if (slug) next.set('commodity', slug)
  else next.delete('commodity')
  const s = next.toString()
  return s ? `/trade?${s}` : '/trade'
}

// A commodity's prices at each place, as text for the table.
export function priceTableRows(r) {
  return r.listings.map((l, i) => ({
    key: `${l.place}-${l.shop}-${i}`,
    placeName: l.place,
    placeTo: l.placeTo,
    shop: l.shop,
    buy: priceText(l.buy),
    sell: priceText(l.sell),
    stock: count(l.stock),
    max: count(l.max),
  }))
}
