// Pure rules for /careers (UX overhaul plan 38). The data is the game's ship
// careers (Combat, Exploration…) and roles (Medium Fighter, Expedition…),
// each with the ships listed for it. A career or role with no ships, and the
// game's "Placeholder" entries, are left out (Gavin's call: they help no one
// choose a ship).

const HIDDEN = new Set(['<= placeholder =>', 'haymaker', 'placeholder'])
const byName = (a, b) => a.name.localeCompare(b.name)
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`
const shipsOf = (g) => g.vehicles || []

export const shipCount = (n) => plural(n, 'ship')

function shown(data, kind) {
  return (data?.[kind] || [])
    .filter((g) => g?.name && !HIDDEN.has(g.name.toLowerCase().trim()) && shipsOf(g).length > 0)
    .sort(byName)
}

// The address of one career or role.
export function groupLink(kind, slug) {
  return kind === 'roles' ? `/careers?tab=roles&role=${encodeURIComponent(slug)}` : `/careers?career=${encodeURIComponent(slug)}`
}

// The careers or roles that match the search: by their own name, or by the
// name of a ship in them (then the row says which ship).
export function groupRows(data, kind, search) {
  const q = (search || '').toLowerCase().trim()
  const rows = []
  for (const g of shown(data, kind)) {
    const own = !q || g.name.toLowerCase().includes(q)
    const hit = own ? null : shipsOf(g).filter((v) => v.name?.toLowerCase().includes(q)).sort(byName)
    if (!own && !hit.length) continue
    let detail
    if (hit?.length) detail = hit.length === 1 ? `Has the ${hit[0].name}` : `Has the ${hit[0].name} and ${plural(hit.length - 1, 'more ship', 'more ships')}`
    // Matched by a ship: the link keeps the search, so the page opens on that ship.
    const to = hit?.length ? `${groupLink(kind, g.slug)}&search=${encodeURIComponent(search.trim())}` : groupLink(kind, g.slug)
    rows.push({
      name: g.name,
      item: { key: g.id ?? g.slug, label: g.name, to, detail, value: shipCount(shipsOf(g).length) },
    })
  }
  return rows
}

// The career or role with this slug, or null when there is none to show.
export function findGroup(data, kind, slug) {
  if (!slug) return null
  return shown(data, kind).find((g) => g.slug === slug) || null
}

const capitalise = (s) => s.charAt(0).toUpperCase() + s.slice(1)

// A tile per ship, by name, filtered by the search. A ship with no page is
// left out and logged.
export function shipTiles(group, search) {
  const q = (search || '').toLowerCase().trim()
  return shipsOf(group)
    .filter((v) => {
      if (v?.slug && v.name) return true
      console.warn(`[careers] ${group.name}: a ship with no page was left out`, v)
      return false
    })
    .filter((v) => !q || v.name.toLowerCase().includes(q))
    .sort(byName)
    .map((v) => {
      const size = v.size_label ? String(v.size_label).toLowerCase() : null
      let note
      if (v.classification) note = size ? `${v.classification}, ${size}` : v.classification
      else if (size) note = capitalise(size)
      return { key: v.id ?? v.slug, to: `/ships/${v.slug}`, src: v.image_url || null, name: v.name, maker: v.manufacturer_name || undefined, note }
    })
}
