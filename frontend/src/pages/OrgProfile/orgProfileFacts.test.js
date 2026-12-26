import { describe, it, expect, vi } from 'vitest'
import {
  cleanSid, dateText, fleetFacts, foldedFleet, memberLine, memberRows, orgLinks, orgRows,
  overlapRows, profileTabs, readView, roleName, rsiFacts, usableShips,
} from './orgProfileFacts'

const side = { hash: 'abc', width: 2048, height: 512, view: 'side' }

describe('dateText', () => {
  it('reads D1 and ISO dates', () => {
    expect(dateText('2026-03-14 08:00:00')).toBe('14 Mar 2026')
    expect(dateText('2026-03-14T08:00:00.000Z')).toBe('14 Mar 2026')
    expect(dateText('not a date')).toBeNull()
    expect(dateText(null)).toBeNull()
  })
})

describe('memberLine', () => {
  it('names SC Bridge and RSI counts and the founding date', () => {
    expect(memberLine({ memberCount: 3, rsi_member_count: 48, createdAt: '2026-03-14 08:00:00' }))
      .toBe('3 members on SC Bridge, 48 on RSI. Founded 14 Mar 2026.')
    expect(memberLine({ memberCount: 1, rsi_member_count: 1 })).toBe('1 member on SC Bridge.')
  })
})

describe('orgLinks', () => {
  it('lists only the links the org has', () => {
    expect(orgLinks({ rsiSid: 'NERDZ', discord: 'https://discord.gg/x' })).toEqual([
      { label: 'RSI page', href: 'https://robertsspaceindustries.com/en/orgs/NERDZ' },
      { label: 'Discord', href: 'https://discord.gg/x' },
    ])
  })
})

describe('profileTabs', () => {
  it('shows Ops only behind its flag and About only with RSI text or for the owner', () => {
    expect(profileTabs({ callerRole: 'member' }, {}).map((t) => t.id)).toEqual(['fleet', 'members', 'analysis'])
    expect(profileTabs({ callerRole: 'owner' }, { ops: true }).map((t) => t.id)).toEqual(['fleet', 'ops', 'members', 'analysis', 'about'])
    expect(profileTabs({ callerRole: 'member', rsi_charter_html: '<p>x</p>' }, {}).map((t) => t.id)).toContain('about')
  })
})

describe('the combined fleet', () => {
  const ships = [
    { vehicle_name: 'Carrack', vehicle_slug: 'carrack', owner_name: 'Kestrel', available_for_ops: 1, org_visibility: 'org', side_render: side, length: 126 },
    { vehicle_name: 'Carrack', vehicle_slug: 'carrack', owner_name: 'Marlow', available_for_ops: 0, org_visibility: 'officers', side_render: side, length: 126 },
    { vehicle_name: 'Arrow', vehicle_slug: 'arrow', owner_name: 'Kestrel', org_visibility: 'public', focus: 'Light Fighter', size_label: 'small' },
  ]

  it('folds copies of a ship into one row, most copies first', () => {
    const rows = foldedFleet(ships)
    expect(rows.map((r) => [r.key, r.count, r.owners, r.ready])).toEqual([
      ['carrack', 2, ['Kestrel', 'Marlow'], 1],
      ['arrow', 1, ['Kestrel'], 0],
    ])
  })

  it('says who can see a ship only to officers', () => {
    const [carrack] = foldedFleet(ships)
    expect(fleetFacts(carrack, true)).toContainEqual({ label: 'Shared with', value: 'Officers only, Org members' })
    expect(fleetFacts(carrack, false).map((f) => f.label)).not.toContain('Shared with')
    expect(fleetFacts(carrack, false)).toContainEqual({ label: 'Ready for ops', value: '1 of 2' })
  })

  it('leaves out and logs a ship with no name or page', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(usableShips([...ships, { vehicle_name: 'X' }])).toHaveLength(3)
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })

  it('opens on the line-up when a ship can be drawn, unless the address says otherwise', () => {
    expect(readView(new URLSearchParams(), ships.slice(0, 2))).toBe('lineup')
    expect(readView(new URLSearchParams('view=list'), ships.slice(0, 2))).toBe('list')
  })
})

describe('members', () => {
  it('puts owners, then admins, then members by name, and drops nameless rows', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const rows = memberRows([
      { id: 'a', userName: 'Zed', role: 'member', createdAt: '2026-06-20 08:00:00' },
      { id: 'b', userName: 'Amy', role: 'admin' },
      { id: 'c', userName: 'Vengeance', role: 'owner' },
      { id: 'd', userName: null, role: 'member' },
    ])
    expect(rows.map((r) => [r.name, r.role])).toEqual([['Vengeance', 'Owner'], ['Amy', 'Admin'], ['Zed', 'Member']])
    expect(rows[2].joined).toBe('20 Jun 2026')
    warn.mockRestore()
  })

  it('names roles in words', () => {
    expect(roleName('owner')).toBe('Owner')
    expect(roleName(undefined)).toBe('Member')
  })
})

describe('overlapRows', () => {
  it('folds copies and links each ship to its page, never a member\u2019s loadout', () => {
    expect(overlapRows([{ role: 'Light Fighter', ships: [
      { name: 'Arrow', slug: 'arrow', fleet_id: 1 }, { name: 'Arrow', slug: 'arrow', fleet_id: 2 }, { name: 'Talon' },
    ] }])).toEqual([{ role: 'Light Fighter', count: 3, ships: [
      { name: 'Arrow', label: 'Arrow × 2', to: '/ships/arrow' },
      { name: 'Talon', label: 'Talon', to: null },
    ] }])
  })
})

describe('rsiFacts', () => {
  it('names what RSI says', () => {
    expect(rsiFacts({ rsi_model: 'Corporation', rsi_member_count: 31000 })).toContainEqual({ label: 'Members on RSI', value: '31,000' })
  })
})

describe('orgRows', () => {
  it('marks the primary org and leaves out rows with no page', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const rows = orgRows([
      { id: '1', name: 'Nerdz', slug: 'nerdz', role: 'owner', memberCount: 3, rsi_model: 'Corporation', rsiSid: 'NERDZ', verified_at: 'x' },
      { id: '2', name: 'Nope' },
    ], '1')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ to: '/orgs/nerdz', role: 'Owner', primary: true, verified: true, detail: '3 members, Corporation' })
    warn.mockRestore()
  })
})

describe('cleanSid', () => {
  it('keeps capitals, digits, hyphens and underscores', () => {
    expect(cleanSid('ex ls!-1_')).toBe('EXLS-1_')
  })
})
