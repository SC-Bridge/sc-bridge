import { parseDate } from '../../lib/dates'

// Pure rules for the admin pages (UX overhaul plan 57).

// Each tab keeps its own address. /users (the account list) is the Users tab.
export const ADMIN_TABS = [
  { id: 'overview', label: 'Overview', path: '/admin' },
  { id: 'versions', label: 'Versions', path: '/admin/versions' },
  { id: 'data', label: 'Data', path: '/admin/data' },
  { id: 'sync', label: 'Sync', path: '/admin/sync' },
  { id: 'cache', label: 'Cache', path: '/admin/cache' },
  { id: 'packs', label: 'Packs', path: '/admin/packs' },
  { id: 'users', label: 'Users', path: '/admin/users' },
]

export function tabForPath(pathname) {
  if (/^\/users\/?$/.test(pathname)) return 'users'
  const match = /^\/admin\/([^/]+)/.exec(pathname)
  const id = match?.[1]
  return ADMIN_TABS.some((t) => t.id === id && id !== 'overview') ? id : 'overview'
}

export const pathForTab = (id) => ADMIN_TABS.find((t) => t.id === id)?.path ?? '/admin'

// "28 Dec 2026, 5:00 pm" in the player's time zone. D1 times without a zone
// are UTC. Null when the value isn't a date.
export function adminDate(value, timeZone) {
  const date = parseDate(value)
  if (!date) return null
  try {
    return new Intl.DateTimeFormat('en-NZ', {
      day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone,
    }).format(date)
  } catch {
    return new Intl.DateTimeFormat('en-NZ', {
      day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
    }).format(date)
  }
}

const count = (n, one, many = `${one}s`) => `${Number(n).toLocaleString('en-US')} ${n === 1 ? one : many}`

// One line saying what a manual sync did. The answer differs per sync.
export function syncSummary(id, data) {
  if (!data || typeof data !== 'object') return 'Done'
  if (id === 'uex') {
    const errors = Array.isArray(data.errors) ? data.errors.length : 0
    const parts = [count(data.commodities ?? 0, 'commodity', 'commodities'), count(data.items ?? 0, 'item')]
    if (errors) parts.push(count(errors, 'error'))
    return parts.join(', ')
  }
  if (id === 'rsi') {
    const parts = []
    if (typeof data.ships === 'number') parts.push(count(data.ships, 'ship'))
    if (typeof data.paints === 'number') parts.push(count(data.paints, 'paint'))
    return parts.length ? parts.join(', ') : 'Sync queued'
  }
  const numbers = Object.entries(data).filter(([, v]) => typeof v === 'number')
  return numbers.length ? numbers.slice(0, 3).map(([k, v]) => `${v.toLocaleString('en-US')} ${k}`).join(', ') : 'Done'
}

export const SYNC_STATUS_WORDS = { success: 'Finished', error: 'Failed', running: 'Running' }
export const syncStatusWord = (status) => SYNC_STATUS_WORDS[status] || status || 'Not known'

// A concept ship's slug: the maker's ship-slug prefix ("aegs", the most
// common prefix among its ships) and the name without the maker's first word,
// so "Aegis Odin" by Aegis is "aegs-odin".
export function conceptSlug(name, maker) {
  if (!name || !maker) return ''
  const prefix = maker.ship_slug_prefix || maker.slug
  const first = maker.name?.split(/\s+/)[0]?.toLowerCase() ?? ''
  let rest = name.toLowerCase()
  if (first && rest.startsWith(`${first} `)) rest = rest.slice(first.length + 1)
  rest = rest.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return rest ? `${prefix}-${rest}` : ''
}

// Makers with the most ships first, so Anvil, Drake and Aegis lead the list.
export function makerOptions(makers) {
  return [...(makers || [])]
    .sort((a, b) => (b.ship_count || 0) - (a.ship_count || 0))
    .map((m) => ({ value: String(m.id), label: m.code ? `${m.name} (${m.code})` : m.name }))
}

// What the image-capture table shows about one capture.
export function captureFacts(cap) {
  const cdn = cap.current_vehicle_image || cap.matched_paint_image
  return {
    matched: !!(cap.vehicle_slug || cap.vehicle_id || cap.matched_paint_id || cap.matched_loot_id || cap.matched_component_id || cap.kind === 'Hangar decoration'),
    onCdn: !!(cdn && cdn.includes('imagedelivery.net')),
    isNew: (cap.seen_count ?? 0) <= 1,
  }
}

// The large RSI picture for a thumbnail (…/subscribers_vault_thumbnail.jpg →
// …/store_large.jpg).
export const rsiLargeUrl = (url) => (url ? url.replace(/\/[^/]+$/, '/store_large.jpg') : null)

export const MATCH_KINDS = [
  { value: 'paint', label: 'Paint' },
  { value: 'fps_weapon', label: 'FPS weapon' },
  { value: 'fps_armour', label: 'FPS armour' },
  { value: 'fps_helmet', label: 'FPS helmet' },
  { value: 'vehicle_component', label: 'Ship component' },
]

export const matchKindLabel = (kind) => MATCH_KINDS.find((k) => k.value === kind)?.label || String(kind || '').replace('_', ' ')

// Where the match picker starts, from the pledge item's kind. FPS equipment
// could be either; weapons are the more common.
export function defaultMatchKind(captureKind) {
  if (captureKind === 'Component') return 'vehicle_component'
  if (captureKind === 'FPS Equipment') return 'fps_weapon'
  return 'paint'
}

// The search a match picker starts with: the title before " - ".
export const matchQuery = (title) => title?.split(' - ')[0] || title || ''

// key=value lines in a pasted or loaded .ini.
export const iniKeyCount = (content) => content.split('\n').filter((l) => l.includes('=')).length

export const ROLES = ['user', 'admin', 'super_admin']
export const ROLE_WORDS = { user: 'Player', admin: 'Admin', super_admin: 'Super admin' }

export const isDeleted = (u) => !!(u.deleted_at || u.deletedAt)
export const userStatus = (u) => (isDeleted(u) ? 'Deleted' : u.banned ? 'Banned' : 'Active')
export const userName = (u) => u.name || u.email

// The account list after the search (name or email) and the role filter.
export function filterUsers(users, query, role) {
  const q = query.trim().toLowerCase()
  return users.filter((u) => {
    if (role !== 'all' && (u.role || 'user') !== role) return false
    if (!q) return true
    return (u.name || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q)
  })
}

// What a role change does, said before it happens.
export function roleChangeText({ name, currentRole, role }) {
  const from = ROLE_WORDS[currentRole] || currentRole
  const to = ROLE_WORDS[role] || role
  const extra = role === 'super_admin' ? ' A super admin can change every account and run every admin action.' : ''
  return `${name} goes from ${from} to ${to}.${extra}`
}
