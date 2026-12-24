import { describe, it, expect } from 'vitest'
import {
  PAGE_SIZE, formatPledgeDate, groupPledges, pledgeMatches, readView, sortItems, sortPledges,
} from './hangarList'

const item = (id, pledgeId, extra = {}) => ({
  id,
  title: `Item ${id}`,
  kind: 'Ship',
  pledge_id: pledgeId,
  pledge_name: `Package - Pledge ${pledgeId}`,
  pledge_value_cents: pledgeId * 1000,
  pledge_currency: 'USD',
  pledge_is_reclaimable: 1,
  pledge_date_parsed: `2024-0${pledgeId}-01`,
  rsi_account_id: 1,
  ...extra,
})

describe('readView', () => {
  const params = (s) => new URLSearchParams(s)
  it('opens on pledges', () => {
    expect(readView(params(''))).toBe('pledges')
    expect(readView(params('view=nonsense'))).toBe('pledges')
  })
  it('opens the item view for ?view=items and the old grid and list links', () => {
    expect(readView(params('view=items'))).toBe('items')
    expect(readView(params('view=grid'))).toBe('items')
    expect(readView(params('view=list'))).toBe('items')
  })
})

describe('groupPledges', () => {
  it('puts each item under its pledge, keeping the order the pledges arrive in', () => {
    const pledges = groupPledges([item(1, 2), item(2, 1), item(3, 2, { kind: 'Skin' })])
    expect(pledges.map((p) => p.id)).toEqual([2, 1])
    expect(pledges[0].items.map((i) => i.id)).toEqual([1, 3])
    expect(pledges[0]).toMatchObject({
      name: 'Package - Pledge 2', title: 'Pledge 2', valueCents: 2000, reclaimable: true, hasShip: true, accountId: 1,
    })
  })
  it('names a pledge after its first item when RSI gave it no name', () => {
    const [p] = groupPledges([item(1, 3, { pledge_name: null })])
    expect(p.title).toBe('Item 1')
  })
  it('marks a pledge that holds no ship', () => {
    const [p] = groupPledges([item(1, 4, { kind: 'Skin' })])
    expect(p.hasShip).toBe(false)
  })
  it('leaves out an item with no pledge, and says so', () => {
    expect(groupPledges([item(1, null)])).toEqual([])
  })
})

describe('pledgeMatches', () => {
  const [p] = groupPledges([item(1, 2, { title: 'Carrack' }), item(2, 2, { title: 'Pirate paint', kind: 'Skin', manufacturer_code: 'ANVL' })])
  it('matches when any item matches the search, kind and maker', () => {
    expect(pledgeMatches(p, { search: 'pirate', kindFilter: 'all', mfrFilter: 'all' })).toBe(true)
    expect(pledgeMatches(p, { search: '', kindFilter: 'Skin', mfrFilter: 'ANVL' })).toBe(true)
    expect(pledgeMatches(p, { search: 'polaris', kindFilter: 'all', mfrFilter: 'all' })).toBe(false)
    expect(pledgeMatches(p, { search: '', kindFilter: 'Insurance', mfrFilter: 'all' })).toBe(false)
  })
  it('matches on the pledge name', () => {
    expect(pledgeMatches(p, { search: 'pledge 2', kindFilter: 'all', mfrFilter: 'all' })).toBe(true)
  })
})

describe('sortPledges', () => {
  const pledges = groupPledges([item(1, 2), item(2, 3, { pledge_name: 'Alpha' }), item(3, 1)])
  it('keeps newest first by date', () => {
    expect(sortPledges(pledges, 'newest').map((p) => p.id)).toEqual([3, 2, 1])
    expect(sortPledges(pledges, 'oldest').map((p) => p.id)).toEqual([1, 2, 3])
  })
  it('sorts by value and by name', () => {
    expect(sortPledges(pledges, 'value').map((p) => p.id)).toEqual([3, 2, 1])
    expect(sortPledges(pledges, 'name').map((p) => p.title)).toEqual(['Alpha', 'Pledge 1', 'Pledge 2'])
  })
  it('does not change the list it was given', () => {
    const before = pledges.map((p) => p.id)
    sortPledges(pledges, 'oldest')
    expect(pledges.map((p) => p.id)).toEqual(before)
  })
})

describe('sortItems', () => {
  const items = [item(1, 2, { title: 'Zeta' }), item(2, 3, { title: 'Alpha' }), item(3, 1, { title: 'Mid' })]
  it('sorts items by their pledge date, value or by title', () => {
    expect(sortItems(items, 'newest').map((i) => i.id)).toEqual([2, 1, 3])
    expect(sortItems(items, 'oldest').map((i) => i.id)).toEqual([3, 1, 2])
    expect(sortItems(items, 'value').map((i) => i.id)).toEqual([2, 1, 3])
    expect(sortItems(items, 'name').map((i) => i.title)).toEqual(['Alpha', 'Mid', 'Zeta'])
  })
})

describe('formatPledgeDate', () => {
  it('writes the day, month and year', () => {
    expect(formatPledgeDate('2024-03-12')).toBe('12 Mar 2024')
  })
  it('gives nothing for a missing or broken date', () => {
    expect(formatPledgeDate(null)).toBeNull()
    expect(formatPledgeDate('not a date')).toBeNull()
  })
})

describe('PAGE_SIZE', () => {
  it('shows 60 items at a time', () => {
    expect(PAGE_SIZE).toBe(60)
  })
})
