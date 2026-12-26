import { getRoleGroup } from '../../lib/roleGroups'
import { lineup } from '../FleetTable/fleetList'

// Pure rules for the org list (/orgs) and an org's profile (/orgs/:slug).

const capitalise = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)

export const plural = (n, word) => `${(n || 0).toLocaleString('en-GB')} ${word}${n === 1 ? '' : 's'}`

const ROLES = { owner: 'Owner', admin: 'Admin', member: 'Member' }
export const roleName = (role) => ROLES[role] || capitalise(role) || 'Member'

const VISIBILITY = { public: 'Everyone', org: 'Org members', officers: 'Officers only' }

/** A date as "14 Mar 2026". D1 writes "2026-03-14 08:00:00" (UTC); ISO works too. Null when unreadable. */
export function dateText(value) {
  if (!value) return null
  const iso = String(value).includes('T') ? String(value) : `${String(value).replace(' ', 'T')}Z`
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

/** The org's own links, each with a name; empty ones left out. */
export function orgLinks(org) {
  return [
    org.rsiSid && { label: 'RSI page', href: `https://robertsspaceindustries.com/en/orgs/${org.rsiSid}` },
    org.homepage && { label: 'Website', href: org.homepage },
    org.discord && { label: 'Discord', href: org.discord },
    org.twitch && { label: 'Twitch', href: org.twitch },
    org.youtube && { label: 'YouTube', href: org.youtube },
  ].filter(Boolean)
}

/** "3 members on SC Bridge, 48 on RSI. Founded 14 Mar 2026." */
export function memberLine(org) {
  const parts = [`${plural(org.memberCount, 'member')} on SC Bridge`]
  if (org.rsi_member_count && org.rsi_member_count !== org.memberCount) parts.push(`${org.rsi_member_count.toLocaleString('en-GB')} on RSI`)
  const founded = dateText(org.createdAt)
  return `${parts.join(', ')}.${founded ? ` Founded ${founded}.` : ''}`
}

/** The tabs an org profile shows. Ops only behind its flag; About only with RSI text, or for the owner who can sync it. */
export function profileTabs(org, features = {}) {
  const hasAbout = !!(org.rsi_model || org.rsi_history_html || org.rsi_manifesto_html || org.rsi_charter_html)
  return [
    { id: 'fleet', label: 'Fleet' },
    features.ops && { id: 'ops', label: 'Ops' },
    { id: 'members', label: 'Members' },
    { id: 'analysis', label: 'Analysis' },
    (hasAbout || org.callerRole === 'owner') && { id: 'about', label: 'About' },
  ].filter(Boolean)
}

/** Ships the page can show. A row with no ship name or page is left out and logged. */
export function usableShips(fleet) {
  return (fleet || []).filter((s) => {
    if (s?.vehicle_name && s.vehicle_slug) return true
    console.warn('Org fleet: ship with no name or page, left out', s)
    return false
  })
}

/** The view: ?view=lineup or list, else the line-up when any ship can be drawn to scale, else the list. */
export function readView(params, ships) {
  const asked = params.get('view')
  if (asked === 'lineup' || asked === 'list') return asked
  return lineup(ships).drawn.length > 0 ? 'lineup' : 'list'
}

const sorted = (set) => [...set].sort((a, b) => a.localeCompare(b))

/**
 * The combined fleet with copies of a ship folded into one row: how many,
 * whose they are, how many are ready for ops and (for officers) who can see
 * them. Biggest count first, then by name.
 */
export function foldedFleet(ships) {
  const bySlug = new Map()
  for (const s of ships) {
    let row = bySlug.get(s.vehicle_slug)
    if (!row) {
      row = { key: s.vehicle_slug, ship: s, count: 0, owners: new Set(), ready: 0, shared: new Set() }
      bySlug.set(s.vehicle_slug, row)
    }
    row.count += 1
    if (s.owner_name) row.owners.add(s.owner_name)
    if (s.available_for_ops) row.ready += 1
    if (VISIBILITY[s.org_visibility]) row.shared.add(VISIBILITY[s.org_visibility])
  }
  return [...bySlug.values()]
    .map((r) => ({ ...r, owners: sorted(r.owners), shared: sorted(r.shared) }))
    .sort((a, b) => b.count - a.count || a.ship.vehicle_name.localeCompare(b.ship.vehicle_name))
}

/** The facts under a folded ship row; empty ones left out. Who can see it only for officers. */
export function fleetFacts(row, canManage) {
  const s = row.ship
  return [
    { label: 'Role', value: s.focus || s.classification ? getRoleGroup(s.focus, s.classification) : null },
    { label: 'Size', value: capitalise(s.size_label) },
    { label: 'Ready for ops', value: row.ready > 0 ? `${row.ready} of ${row.count}` : null },
    { label: 'Shared with', value: canManage && row.shared.length > 0 ? row.shared.join(', ') : null },
  ].filter((f) => f.value)
}

/** Members, owners first, then admins, then by name. */
export function memberRows(members) {
  const rank = { owner: 0, admin: 1 }
  return (members || [])
    .filter((m) => {
      if (m?.userName) return true
      console.warn('Org members: member with no name, left out', m)
      return false
    })
    .map((m) => ({ key: m.id, name: m.userName, image: m.userImage, role: roleName(m.role), rank: rank[m.role] ?? 2, joined: dateText(m.createdAt) }))
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name))
}

/** Ships in the org that do the same job; copies fold, each links to its ship page. */
export function overlapRows(redundancies) {
  return (redundancies || []).map((group) => {
    const byName = new Map()
    for (const ship of group.ships || []) {
      const s = typeof ship === 'string' ? { name: ship } : ship
      const seen = byName.get(s.name)
      if (seen) seen.count += 1
      else byName.set(s.name, { name: s.name, slug: s.slug, count: 1 })
    }
    const ships = [...byName.values()].map((s) => ({
      name: s.name,
      label: s.count > 1 ? `${s.name} × ${s.count}` : s.name,
      to: s.slug ? `/ships/${s.slug}` : null,
    }))
    return { role: group.role, count: (group.ships || []).length, ships }
  })
}

/** What RSI says about the org; empty ones left out by FactList. */
export function rsiFacts(org) {
  return [
    { label: 'Kind of org', value: org.rsi_model },
    { label: 'Main focus', value: org.rsi_primary_focus },
    { label: 'Second focus', value: org.rsi_secondary_focus },
    { label: 'Commitment', value: org.rsi_commitment },
    { label: 'Roleplay', value: org.rsi_roleplay },
    { label: 'Members on RSI', value: org.rsi_member_count ? org.rsi_member_count.toLocaleString('en-GB') : null },
  ]
}

/** The org list: name order, each with a line in words. Rows with no name or slug are left out and logged. */
export function orgRows(orgs, primaryOrgId) {
  return (orgs || [])
    .filter((o) => {
      if (o?.name && o.slug) return true
      console.warn('Orgs: org with no name or page, left out', o)
      return false
    })
    .map((o) => ({
      key: o.id,
      id: o.id,
      name: o.name,
      to: `/orgs/${o.slug}`,
      logo: o.logo,
      role: roleName(o.role),
      verified: !!o.verified_at,
      primary: o.id === primaryOrgId,
      detail: [plural(o.memberCount, 'member'), o.rsi_model].filter(Boolean).join(', '),
      rsi: o.rsiSid ? `https://robertsspaceindustries.com/en/orgs/${o.rsiSid}` : null,
    }))
}

/** An RSI org SID as typed: capitals, digits, hyphens and underscores only. */
export const cleanSid = (text) => String(text || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20)
