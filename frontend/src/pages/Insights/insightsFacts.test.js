import { describe, it, expect, vi } from 'vitest'
import {
  TAB_FOR_PATH, PATH_FOR_TAB, tabForPath, roleShips, gapRows, overlapGroups, insuranceNumbers, costlyWithoutLifetime,
  providerName, analysisFacts,
} from './insightsFacts'

describe('tabs and paths', () => {
  it('opens the tab for each address', () => {
    expect(tabForPath('/insights')).toBe('fleet')
    expect(tabForPath('/analysis')).toBe('ai')
    expect(tabForPath('/analysis/history')).toBe('history')
    expect(tabForPath('/analysis/history/')).toBe('history')
    expect(tabForPath('/elsewhere')).toBe('fleet')
    expect(PATH_FOR_TAB.ai).toBe('/analysis')
    expect(Object.keys(TAB_FOR_PATH)).toHaveLength(3)
  })
})

describe('roleShips', () => {
  it('folds copies, sorts names, joins Transporter into Transport, biggest role first', () => {
    const rows = roleShips({
      Combat: ['Arrow', 'Gladius', 'Arrow'],
      Transport: ['PTV'],
      Transporter: ['Liberator'],
      Medical: [],
    })
    expect(rows).toEqual([
      { role: 'Combat', count: 3, ships: ['Arrow × 2', 'Gladius'] },
      { role: 'Transport', count: 2, ships: ['Liberator', 'PTV'] },
    ])
  })
  it('copes with nothing', () => {
    expect(roleShips(undefined)).toEqual([])
  })
})

describe('gapRows', () => {
  it('orders high, medium, low and says the priority in words', () => {
    const rows = gapRows([
      { role: 'Data', priority: 'low', description: 'd', suggestions: [] },
      { role: 'Fuel', priority: 'high', description: 'f', suggestions: [{ name: 'Starfarer', slug: 'starfarer' }, 'Plain'] },
      { role: 'Repair', priority: 'odd', description: 'r' },
    ])
    expect(rows.map((r) => [r.role, r.priority])).toEqual([['Fuel', 'High priority'], ['Data', 'Low priority'], ['Repair', 'Low priority']])
    expect(rows[0].suggestions).toEqual([{ name: 'Starfarer', to: '/ships/starfarer' }, { name: 'Plain', to: null }])
    expect(rows[2].suggestions).toEqual([])
  })
})

describe('overlapGroups', () => {
  it('folds copies of a ship and links each to its loadout', () => {
    const groups = overlapGroups([{ role: 'Light Fighter', ships: [
      { name: 'Arrow', slug: 'arrow', fleet_id: 1 },
      { name: 'Arrow', slug: 'arrow', fleet_id: 2 },
      { name: 'Talon', slug: null, fleet_id: 3 },
      'Plain',
    ] }])
    expect(groups).toEqual([{ role: 'Light Fighter', count: 4, ships: [
      { name: 'Arrow', label: 'Arrow × 2', to: '/loadout/arrow?fleet_id=1' },
      { name: 'Talon', label: 'Talon', to: null },
      { name: 'Plain', label: 'Plain', to: null },
    ] }])
  })
})

describe('insurance', () => {
  it('counts lifetime, limited and not known', () => {
    expect(insuranceNumbers({ total_vehicles: 10, lti_count: 6, non_lti_count: 3 })).toEqual([
      { label: 'Lifetime insurance', value: '6' },
      { label: 'Limited insurance', value: '3' },
      { label: 'Insurance not known', value: '1' },
    ])
  })
  it('names ships over $200 without lifetime insurance', () => {
    expect(costlyWithoutLifetime([
      { ship_name: 'Hull D', pledge_cost: '$350.00 USD' },
      { ship_name: 'Pisces', pledge_cost: '$45.00 USD' },
      { ship_name: 'Odd', pledge_cost: null },
      { ship_name: 'Big', pledge_cost: 900 },
    ])).toEqual(['Hull D', 'Big'])
  })
})

describe('analysis facts', () => {
  it('names the provider, model, date and ship count', () => {
    expect(providerName('anthropic')).toBe('Claude')
    expect(providerName('mystery')).toBe('mystery')
    expect(analysisFacts({ provider: 'anthropic', model: 'm', vehicle_count: 32, created_at: '2026-12-20T09:15:00Z' }, 'UTC'))
      .toBe('Claude, m, 32 ships, 20 Dec 2026')
  })
  it('leaves out what it does not have', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(analysisFacts({ provider: 'openai', created_at: 'nonsense' }, 'UTC')).toBe('ChatGPT')
    expect(analysisFacts({ vehicle_count: 1 }, 'UTC')).toBe('1 ship')
    warn.mockRestore()
  })
})
