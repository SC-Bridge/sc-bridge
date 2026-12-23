// What /shops shows (UX overhaul plan 33). Pure. Shops are placed by the
// Locations list's rules (pages/POI/locationsList.js); this file adds the
// links, the filters the old page's address used (?type, ?loc) and the rows.
import { shopRows, filterShops, shopTypeLabel, plural } from '../POI/locationsList'

export const DEFAULTS = { q: '', type: 'all', system: 'all', loc: 'all', page: '' }
export const PAGE_SIZE = 50

// Shop places whose star map page has another name. The gateways are keyed
// by the system they sit in ("Pyro Gateway (Stanton)" is in Stanton).
const PLACE_PAGES = {
  'Pyro Gateway (Stanton)': 'rr-jp-stantonpyro',
  'Nyx Gateway (Stanton)': 'rr-jp-stantonmagnus',
  'Terra Gateway (Stanton)': 'rr-jp-stantonterra',
  'Stanton Gateway (Pyro)': 'rr-jp-pyrostanton',
  'Nyx Gateway (Pyro)': 'rr-jp-pyronyx',
  'Pyro Gateway (Nyx)': 'rr-jp-nyxpyro',
  'Stanton Gateway (Nyx)': 'rr-jp-nyxcastra',
  'Checkmate Station': 'rr-p2-l4',
  'Green Imperial Housing Exchange': 'lorville',
}
// Shop places with no page: a station that is gone, and groups of places.
const NO_PAGE = new Set(['Port Olisar', 'Outposts', 'Rest Stops', 'All Rest Stops'])

// A place's page. The location API matches a name with its punctuation
// dropped, so "Bullock's Reach" is /poi/bullock-s-reach.
export function placeLink(name) {
  if (!name || NO_PAGE.has(name)) return null
  if (PLACE_PAGES[name]) return `/poi/${PLACE_PAGES[name]}`
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return slug ? `/poi/${slug}` : null
}

// Every shop that stocks something: the Locations list's row, its page and its place's page.
export function shopList(shops) {
  return shopRows(shops).map((r) => ({
    ...r,
    location: r.shop.location_name || null,
    to: `/poi/shop/${encodeURIComponent(r.slug)}`,
    placeTo: placeLink(r.shop.location_name),
  }))
}

// The old page offered types no shop has (Admin, Event); those mean any type.
export function chosenType(type, rows) {
  if (!type || type === 'all') return 'all'
  const want = type.toLowerCase()
  return rows.some((r) => r.type === want) ? want : 'all'
}

export function filterShopList(rows, f) {
  const type = chosenType(f.type, rows)
  const byPlace = f.loc === 'unlocated'
    ? rows.filter((r) => !r.location)
    : f.loc && f.loc !== 'all' ? rows.filter((r) => r.location === f.loc) : rows
  return filterShops(byPlace, { q: f.q || '', system: f.system || 'all', shopType: type })
}

export function shopFilterOptions(rows) {
  const types = [...new Set(rows.map((r) => r.type).filter(Boolean))]
    .map((t) => ({ value: t, label: shopTypeLabel(t) }))
    .sort((a, b) => a.label.localeCompare(b.label))
  const places = [...new Set(rows.map((r) => r.location).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b))
    .map((p) => ({ value: p, label: p }))
  const unlocated = rows.some((r) => !r.location) ? [{ value: 'unlocated', label: 'Place not listed' }] : []
  return {
    types: [{ value: 'all', label: 'Any type' }, ...types],
    places: [{ value: 'all', label: 'Any place' }, ...places, ...unlocated],
  }
}

// One shop as a LinkList row: the shop's page, and its place's page apart.
export function shopListItem(r) {
  return {
    key: r.key,
    label: r.name,
    to: r.to,
    detail: shopTypeLabel(r.type),
    place: { label: r.place || 'Place not listed', to: r.place ? r.placeTo : null },
    value: plural(r.items, 'item'),
  }
}

// The Item Finder, searching for an item (its page lists the shops that sell it).
export function itemSearchLink(q) {
  const text = (q || '').trim()
  return text ? `/loot?${new URLSearchParams({ q: text })}` : '/loot'
}
