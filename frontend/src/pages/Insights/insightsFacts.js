// Pure rules for Insights (UX overhaul plan 45): which tab an address opens,
// the fleet tab's role lists, gaps, overlaps and insurance, and the facts line
// under an AI analysis.

export const TAB_FOR_PATH = { '/insights': 'fleet', '/analysis': 'ai', '/analysis/history': 'history' }
export const PATH_FOR_TAB = { fleet: '/insights', ai: '/analysis', history: '/analysis/history' }

export function tabForPath(pathname) {
  const path = (pathname || '').replace(/\/+$/, '')
  return TAB_FOR_PATH[path] ?? 'fleet'
}

const plural = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`
export const shipCount = (n) => plural(n, 'ship')

// Copies of one ship fold into "Name × N"; names sorted.
function folded(names) {
  const counts = new Map()
  for (const n of names) counts.set(n, (counts.get(n) || 0) + 1)
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([n, c]) => (c > 1 ? `${n} × ${c}` : n))
}

/**
 * Each role with its ships, biggest role first. "Transporter" joins
 * "Transport", as on My hangar (Gavin's call, plan 40). Empty roles left out.
 */
export function roleShips(categories) {
  const byRole = new Map()
  for (const [role, ships] of Object.entries(categories || {})) {
    const name = role === 'Transporter' ? 'Transport' : role
    byRole.set(name, [...(byRole.get(name) || []), ...(ships || [])])
  }
  return [...byRole.entries()]
    .filter(([, ships]) => ships.length > 0)
    .map(([role, ships]) => ({ role, count: ships.length, ships: folded(ships) }))
    .sort((a, b) => b.count - a.count || a.role.localeCompare(b.role))
}

const PRIORITY = { high: [0, 'High priority'], medium: [1, 'Medium priority'], low: [2, 'Low priority'] }

/** Roles the fleet lacks, high priority first, with ships to consider. */
export function gapRows(gaps) {
  return (gaps || [])
    .map((g) => {
      const [rank, priority] = PRIORITY[g.priority] ?? PRIORITY.low
      const suggestions = (g.suggestions || []).map((s) => (typeof s === 'string'
        ? { name: s, to: null }
        : { name: s.name, to: s.slug ? `/ships/${s.slug}` : null }))
      return { role: g.role, priority, rank, description: g.description, suggestions }
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ rank, ...row }) => row)
}

/** Ships that do the same job; copies fold, each links to its loadout. */
export function overlapGroups(redundancies) {
  return (redundancies || []).map((group) => {
    const byName = new Map()
    for (const ship of group.ships || []) {
      const s = typeof ship === 'string' ? { name: ship } : ship
      const seen = byName.get(s.name)
      if (seen) seen.count += 1
      else byName.set(s.name, { name: s.name, slug: s.slug, fleetId: s.fleet_id, count: 1 })
    }
    const ships = [...byName.values()].map((s) => ({
      name: s.name,
      label: s.count > 1 ? `${s.name} × ${s.count}` : s.name,
      to: s.slug && s.fleetId ? `/loadout/${s.slug}?fleet_id=${s.fleetId}` : null,
    }))
    return { role: group.role, count: (group.ships || []).length, ships }
  })
}

export function insuranceNumbers(overview) {
  const total = overview.total_vehicles || 0
  const lti = overview.lti_count || 0
  const limited = overview.non_lti_count || 0
  return [
    { label: 'Lifetime insurance', value: lti.toLocaleString('en-US') },
    { label: 'Limited insurance', value: limited.toLocaleString('en-US') },
    { label: 'Insurance not known', value: Math.max(0, total - lti - limited).toLocaleString('en-US') },
  ]
}

/** Names of ships pledged for over $200 that lack lifetime insurance. */
export function costlyWithoutLifetime(nonLifetimeShips) {
  return (nonLifetimeShips || [])
    .filter((s) => {
      const cost = typeof s.pledge_cost === 'string' ? parseFloat(s.pledge_cost.replace(/[^0-9.]/g, '')) : s.pledge_cost
      return cost > 200
    })
    .map((s) => s.ship_name || s.name)
}

const PROVIDERS = { anthropic: 'Claude', openai: 'ChatGPT', google: 'Gemini' }
export const providerName = (p) => PROVIDERS[p] ?? p

function dateText(iso, timeZone, withTime) {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) {
    if (iso) console.warn(`[insights] unreadable date "${iso}"`)
    return null
  }
  const opts = { day: 'numeric', month: 'short', year: 'numeric', ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}) }
  try {
    return d.toLocaleString('en-GB', { ...opts, timeZone })
  } catch {
    return d.toLocaleString('en-GB', opts)
  }
}

export const analysisDate = (iso, timeZone) => dateText(iso, timeZone, true)

/** "Claude, Model B, 32 ships, 20 Dec 2026": what is known, in that order. */
export function analysisFacts(meta, timeZone) {
  return [
    meta.provider && providerName(meta.provider),
    meta.model,
    meta.vehicle_count != null && shipCount(meta.vehicle_count),
    dateText(meta.created_at, timeZone, false),
  ].filter(Boolean).join(', ')
}
