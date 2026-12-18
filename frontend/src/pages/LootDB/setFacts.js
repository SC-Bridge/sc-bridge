// What the armour set page shows, kept apart from the page so it can be
// tested on its own (UX overhaul plan 23): the pieces head to toe, the
// resistance each piece gives, and where the set can be found, merged across
// its pieces so a place that drops the whole set comes first. A figure the
// data lacks is left out, never shown as a dash, "N/A" or "NaN".
import { RESISTANCE_KEYS, humanizeRawDisplayName } from '../../lib/lootDisplay'
import { RESIST_NAMES, placeRows, npcRows, missionRows } from './detailFacts'

// Head to toe, then what is worn under or carried.
const PIECE_ORDER = ['Helmet', 'Core', 'Chestplate', 'Backplate', 'Arms', 'Gloves', 'Legs', 'Boots', 'Backpack', 'Undersuit']

export function pieceKind(piece) {
  const words = String(piece.name || '').split(/\s+/)
  const found = PIECE_ORDER.find((kind) => words.includes(kind))
  if (found) return found
  return piece.category === 'helmet' ? 'Helmet' : 'Piece'
}

const rank = (piece) => {
  const i = PIECE_ORDER.indexOf(pieceKind(piece))
  return i === -1 ? PIECE_ORDER.length : i
}

export function orderPieces(pieces) {
  return [...(pieces || [])].sort((a, b) => rank(a) - rank(b) || String(a.name).localeCompare(String(b.name)))
}

const pieceName = (piece) => humanizeRawDisplayName(piece.name)

function percent(v) {
  const n = typeof v === 'number' ? v : Number.NaN
  return Number.isFinite(n) ? Math.round((1 - n) * 100) : null
}

// Each piece protects its own part of the body, so the set's figure is what
// one piece gives: a single number when the pieces agree, else the range.
export function setNumbers(pieces) {
  return RESISTANCE_KEYS.flatMap((key) => {
    const values = (pieces || []).map((p) => percent(p.item_details?.[key])).filter((v) => v !== null)
    if (values.length === 0) return []
    const low = Math.min(...values)
    const high = Math.max(...values)
    return [{ label: RESIST_NAMES[key], value: low === high ? `${low}%` : `${low}–${high}%` }]
  })
}

export function pieceRows(pieces) {
  return orderPieces(pieces).map((p) => ({
    key: p.uuid,
    label: pieceName(p),
    to: `/loot/${p.uuid}/detail`,
    detail: [pieceKind(p), p.sub_type, p.rarity && p.rarity !== 'N/A' ? p.rarity : null].filter(Boolean).join(', '),
  }))
}

function inWords(kinds, total) {
  if (total > 1 && kinds.length === total) return `All ${total} pieces`
  if (kinds.length <= 1) return kinds[0] ?? null
  return `${kinds.slice(0, -1).join(', ')} and ${kinds[kinds.length - 1]}`
}

// Rows built over every piece's entries, then told which pieces each row
// covers. Rows covering more of the set move up; the row order within the
// same count is the one the row builder chose (best chance first, for places).
function mergeAcrossPieces(pieces, source, build, joinDetail) {
  const ordered = orderPieces(pieces)
  const kindsByKey = new Map()
  for (const p of ordered) {
    for (const row of build(p.locations?.[source])) {
      const kinds = kindsByKey.get(row.key) ?? []
      const kind = pieceKind(p)
      if (!kinds.includes(kind)) kinds.push(kind)
      kindsByKey.set(row.key, kinds)
    }
  }
  const rows = build(ordered.flatMap((p) => p.locations?.[source] || []))
  return rows
    .map((row, i) => {
      const kinds = kindsByKey.get(row.key) ?? []
      return { row: { ...row, detail: joinDetail(row.detail, inWords(kinds, ordered.length)) }, count: kinds.length, i }
    })
    .sort((a, b) => b.count - a.count || a.i - b.i)
    .map(({ row }) => row)
}

export function setPlaceRows(pieces) {
  return mergeAcrossPieces(pieces, 'containers', placeRows, (_, which) => which)
}

// "Criminal gang, carries all 4 pieces" or "Carries the core and arms".
function carries(which, total) {
  if (!which) return null
  if (which === `All ${total} pieces`) return `carries all ${total} pieces`
  return `carries the ${which.toLowerCase()}`
}

export function setNpcRows(pieces) {
  const total = (pieces || []).length
  return mergeAcrossPieces(pieces, 'npcs', npcRows, (faction, which) => {
    const what = carries(which, total)
    if (!what) return faction
    if (!faction) return what.charAt(0).toUpperCase() + what.slice(1)
    return `${faction}, ${what}`
  })
}

// The set data names a shop only by its id, so each sold piece links to its
// own page, which lists the shops with their names and prices.
export function setShopRows(pieces) {
  return orderPieces(pieces).flatMap((p) => {
    const count = new Set((p.locations?.shops || []).map((s) => s.location_key).filter(Boolean)).size
    if (count === 0) return []
    return [{ key: p.uuid, label: pieceName(p), to: `/loot/${p.uuid}/detail`, detail: `Sold in ${count} ${count === 1 ? 'shop' : 'shops'}` }]
  })
}

export function setMissionRows(awardingContracts, pieces) {
  const contracts = (awardingContracts || [])
    .filter((c) => c.id != null && c.title)
    .map((c) => ({ key: `contract:${c.id}`, label: c.title, to: `/missions?view=all&highlight=${c.id}` }))
  const givers = missionRows(orderPieces(pieces).flatMap((p) => p.locations?.contracts || []))
  return [...contracts, ...givers]
}
