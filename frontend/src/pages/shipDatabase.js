import { renderUrl } from '../lib/renders'

// Pure helpers for the Ship Database (UX overhaul plan 15).

const DAY_MS = 24 * 60 * 60 * 1000

// The featured ship: one flight-ready ship with a render, a different one each
// UTC day and the same one for everyone that day. The pool is sorted by slug
// so the order of the API's list does not matter.
export function featuredShip(ships, now = new Date()) {
  const pool = (ships || [])
    .filter((s) => s.render && s.production_status === 'flight_ready')
    .sort((a, b) => a.slug.localeCompare(b.slug))
  if (pool.length === 0) return null
  const day = Math.floor(now.getTime() / DAY_MS)
  return pool[day % pool.length]
}

// Where the retired /salvageable page sends a player: the Ship Database with
// the salvageable filter on, keeping the old page's search and salvage type.
export function salvageableTarget(search) {
  const params = new URLSearchParams(search)
  params.set('salvageable', '1')
  return `/ships?${params.toString()}`
}

// The filters a player can set; sort, order, view and page are not filters.
export const FILTER_KEYS = ['q', 'mfr', 'class', 'size', 'status', 'salvageable', 'variant']

export function hasActiveFilters(params) {
  return FILTER_KEYS.some((k) => {
    const v = params.get(k)
    return v && v !== 'all'
  })
}

const crewText = (min, max) => {
  if (min == null || max == null) return null
  return min === max ? String(min) : `${min}–${max}`
}

// Up to four key numbers for a tile or row. A value a ship does not have
// (no cargo, no price) is a fact about the ship, not a fault, so it is left
// out here rather than passed on for KeyNumbers to log.
export function shipNumbers(ship) {
  const out = []
  if (ship.size_label) out.push({ label: 'Size', value: readable(ship.size_label) })
  const crew = crewText(ship.crew_min, ship.crew_max)
  if (crew) out.push({ label: 'Crew', value: crew })
  if (ship.cargo > 0) out.push({ label: 'Cargo', value: ship.cargo.toLocaleString('en-US'), unit: 'SCU' })
  if (ship.pledge_price > 0) out.push({ label: 'Pledge', value: `$${ship.pledge_price.toLocaleString('en-US')}` })
  else if (ship.price_auec > 0) out.push({ label: 'In game', value: ship.price_auec.toLocaleString('en-US'), unit: 'aUEC' })
  return out
}

const absolute = (url) => (url?.startsWith('http') ? url : null)

// The picture for a ship: its render, else an absolute RSI image (SC Wiki's
// relative paths do not load), else its base hull's image.
export function shipImage(ship, baseImage) {
  if (ship.render) return renderUrl(ship.render, 512)
  return absolute(ship.image_url_small) || absolute(ship.image_url_medium) || absolute(ship.image_url) || baseImage || null
}

// For ships with no usable image, the image of the base hull found by
// shortening the name a word at a time ("Cutlass Black Best In Show" →
// "Cutlass Black").
export function baseImages(ships) {
  const result = new Map()
  if (!ships) return result
  const withImages = new Map()
  for (const s of ships) {
    const img = shipImage(s, null)
    if (img) withImages.set(s.name.toLowerCase(), img)
  }
  for (const s of ships) {
    if (shipImage(s, null)) continue
    const words = s.name.toLowerCase().split(/\s+/)
    for (let len = words.length - 1; len >= 1; len--) {
      const img = withImages.get(words.slice(0, len).join(' '))
      if (img) {
        result.set(s.slug, img)
        break
      }
    }
  }
  return result
}

const STATUS_LABELS = { flight_ready: 'Flight ready', in_production: 'In production', in_concept: 'Concept' }

// A data key in sentence case: "multi_role" → "Multi role".
export function readable(key) {
  if (STATUS_LABELS[key]) return STATUS_LABELS[key]
  const words = String(key).replace(/_/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export const SALVAGE_LABELS = { derelict_salvage: 'Derelict (salvage)', derelict: 'Derelict', boarded: 'Boarded (mission)' }

export const salvageLabel = (type) => SALVAGE_LABELS[type] || readable(type)

// Salvage data by slug: the salvage types each salvageable ship has.
export function salvageTypes(salvageShips) {
  const map = new Map()
  for (const s of salvageShips || []) {
    map.set(s.slug, String(s.variant_types || '').split(',').map((t) => t.trim()).filter(Boolean))
  }
  return map
}

const price = (s) => (s.acquisition_type === 'ingame_shop' ? s.price_auec || 0 : s.pledge_price || 0)

export function filterAndSort(ships, f, salvage) {
  const q = f.q.trim().toLowerCase()
  const items = (ships || []).filter((s) => {
    if (q && !`${s.name} ${s.manufacturer_name || ''} ${s.focus || ''}`.toLowerCase().includes(q)) return false
    if (f.mfr !== 'all' && s.manufacturer_name !== f.mfr) return false
    if (f.size !== 'all' && s.size_label !== f.size) return false
    if (f.cls !== 'all' && s.classification !== f.cls) return false
    if (f.status !== 'all' && s.production_status !== f.status) return false
    if (f.salvageable) {
      const types = salvage.get(s.slug)
      if (!types) return false
      if (f.variant !== 'all' && !types.includes(f.variant)) return false
    }
    return true
  })
  const dir = f.dir === 'desc' ? -1 : 1
  items.sort((a, b) => {
    if (f.sort === 'price') return dir * (price(a) - price(b)) || a.name.localeCompare(b.name)
    if (f.sort === 'cargo') return dir * ((a.cargo || 0) - (b.cargo || 0)) || a.name.localeCompare(b.name)
    return dir * a.name.localeCompare(b.name)
  })
  return items
}

// Distinct values of one field, sorted, as Select options after "all".
export function optionsFor(ships, field, allLabel, label = (v) => v) {
  const values = [...new Set((ships || []).map((s) => s[field]).filter(Boolean))].sort()
  return [{ value: 'all', label: allLabel }, ...values.map((v) => ({ value: v, label: label(v) }))]
}
