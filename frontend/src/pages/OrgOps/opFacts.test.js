import { describe, it, expect, vi } from 'vitest'
import {
  crewRows, earningsSummary, joinLink, linkExpired, money, opPermissions, opRows, parseAmount,
  payoutRows, readStatusFilter, shipRows, statusWord, timeFacts,
} from './opFacts'

const base = (over = {}) => ({
  op: { status: 'active', created_by: 'lead', ...over.op },
  participants: over.participants ?? [{ user_id: 'lead' }, { user_id: 'crew' }, { user_id: 'gone', left_at: '2026-12-27 07:00:00' }],
  callerRole: over.callerRole ?? 'member',
})

describe('status', () => {
  it('reads in words', () => {
    expect(statusWord('active')).toBe('Under way')
    expect(statusWord('completed')).toBe('Finished')
  })

  it('reads an unknown status as planning and logs it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(statusWord('weird')).toBe('Planning')
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('keeps only known filters', () => {
    expect(readStatusFilter('active')).toBe('active')
    expect(readStatusFilter('archived')).toBe('')
  })
})

describe('what a player may do', () => {
  it('lets someone not on an open op join, but not leave', () => {
    const can = opPermissions(base(), 'stranger')
    expect(can.canJoin).toBe(true)
    expect(can.canLeave).toBe(false)
    expect(can.canManage).toBe(false)
  })

  it('lets crew leave and log the take, but not the leader leave', () => {
    expect(opPermissions(base(), 'crew')).toMatchObject({ canLeave: true, canLogEarning: true, canJoin: false })
    expect(opPermissions(base(), 'lead')).toMatchObject({ canLeave: false, canComplete: true, canShare: true })
  })

  it('treats someone who left as not on the op', () => {
    expect(opPermissions(base(), 'gone').canJoin).toBe(true)
  })

  it('lets org admins manage an op they did not set up', () => {
    expect(opPermissions(base({ callerRole: 'admin', op: { status: 'planning' } }), 'stranger')).toMatchObject({ canManage: true, canStart: true })
  })

  it('closes a finished op to joining, and opens rating to its crew', () => {
    const can = opPermissions(base({ op: { status: 'completed' } }), 'crew')
    expect(can).toMatchObject({ canJoin: false, canLeave: false, canRate: true, canCancel: false })
  })
})

describe('rows', () => {
  it('lists the ops with their detail in words', () => {
    const [row] = opRows([{ id: 7, name: 'Halo run', status: 'active', op_type_label: 'Mining Run', participant_count: 1, creator_name: 'Rook', created_at: null }])
    expect(row).toMatchObject({ name: 'Halo run', status: 'Under way', detail: 'Mining Run, 1 player, set up by Rook', created: null })
  })

  it('puts the crew still on the op first and says when the others left', () => {
    const rows = crewRows([
      { id: 1, user_id: 'a', user_name: 'Ash', left_at: '2026-12-27 07:40:00', role: 'member' },
      { id: 2, user_id: 'b', user_name: 'Bo', role: 'leader' },
    ], 'b')
    expect(rows.map((r) => r.name)).toEqual(['Bo', 'Ash'])
    expect(rows[0]).toMatchObject({ role: 'Leader', isYou: true, left: null })
    expect(rows[1].left).toMatch(/27 Dec 2026/)
  })

  it('names a ship by its custom name with the ship under it', () => {
    const [s] = shipRows([{ id: 1, custom_name: 'Jean-Luc', vehicle_name: 'Carrack', vehicle_slug: 'carrack', owner_name: 'Rook', role: 'Scout' }])
    expect(s).toMatchObject({ name: 'Jean-Luc', ship: 'Carrack', slug: 'carrack', detail: 'Flown by Rook, Scout' })
  })

  it('uses the ship render, else its store picture', () => {
    const [a, b] = shipRows([
      { id: 1, vehicle_name: 'Carrack', render: { hash: 'abc', width: 1, height: 1, view: 'iso' }, image_url: 'store.jpg' },
      { id: 2, vehicle_name: 'Mole', render: null, image_url: 'mole.jpg' },
    ])
    expect(a.render).toMatch(/\/abc\/512\.webp$/)
    expect(b.render).toBe('mole.jpg')
  })

  it('totals the take and leaves out a row with no amount', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const sum = earningsSummary([{ id: 1, amount: 412000, logged_by_name: 'Ash' }, { id: 2, amount: 'x' }, { id: 3, amount: 1500, note: 'Fuel' }])
    expect(sum.total).toBe('413,500 aUEC')
    expect(sum.rows).toHaveLength(2)
    warn.mockRestore()
  })

  it('lists the pay with paid in words', () => {
    expect(payoutRows([{ user_id: 'a', user_name: 'Ash', amount: 300250, paid: 1 }])).toEqual([
      { key: 'a', userId: 'a', name: 'Ash', amount: '300,250 aUEC', paid: true },
    ])
  })

  it('leaves out times the op does not have', () => {
    expect(timeFacts({ created_at: '2026-12-26 06:00:00' }).map((f) => f.label)).toEqual(['Set up'])
  })
})

describe('small rules', () => {
  it('formats money and leaves out what is not a number', () => {
    expect(money(1234)).toBe('1,234 aUEC')
    expect(money('nope')).toBeNull()
  })

  it('reads a typed amount', () => {
    expect(parseAmount('412,000')).toBe(412000)
    expect(parseAmount('0')).toBeNull()
    expect(parseAmount('12.5')).toBeNull()
  })

  it('builds the join link and knows when it ran out (D1 time is UTC)', () => {
    expect(joinLink('HALO7Q', 'https://scbridge.app')).toBe('https://scbridge.app/join/HALO7Q')
    const now = Date.parse('2026-12-27T10:00:00Z')
    expect(linkExpired('2026-12-27 09:59:00', now)).toBe(true)
    expect(linkExpired('2026-12-27 10:01:00', now)).toBe(false)
    expect(linkExpired(null, now)).toBe(false)
  })
})
