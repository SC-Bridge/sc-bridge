import { describe, it, expect, vi } from 'vitest'
import {
  costText, dateText, groupShips, insuranceText, kindOf, matches, readFilters, shipRows,
} from './insuranceList'

const ship = (over = {}) => ({ ship_name: 'Carrack', slug: 'carrack', is_lifetime: false, insurance_label: null, duration_months: null, warbond: false, ...over })

describe('kindOf', () => {
  it('reads lifetime, limited and unknown', () => {
    expect(kindOf(ship({ is_lifetime: true, insurance_label: 'LTI' }))).toBe('lifetime')
    expect(kindOf(ship({ insurance_label: '120 Month Insurance', duration_months: 120 }))).toBe('limited')
    expect(kindOf(ship({ duration_months: 6 }))).toBe('limited')
    expect(kindOf(ship())).toBe('unknown')
  })
})

describe('insuranceText', () => {
  it('says the cover in words', () => {
    expect(insuranceText(ship({ is_lifetime: true }))).toBe('Lifetime')
    expect(insuranceText(ship({ duration_months: 120, insurance_label: '120 Month Insurance' }))).toBe('120 months')
    expect(insuranceText(ship({ duration_months: 1 }))).toBe('1 month')
    expect(insuranceText(ship({ insurance_label: 'Standard' }))).toBe('Standard')
    expect(insuranceText(ship())).toBe('Not known')
  })
})

describe('costText', () => {
  it('reads dollars, gifts and in-game credits', () => {
    expect(costText('$1,000.00 USD')).toEqual({ dollars: 1000 })
    expect(costText('$0.00 USD')).toEqual({ text: 'Gift' })
    expect(costText('¤40,000 UEC')).toEqual({ text: 'Paid in UEC' })
    expect(costText(null)).toBeNull()
    expect(costText('free')).toBeNull()
  })
})

describe('dateText', () => {
  it('writes ISO and RSI dates the same way', () => {
    expect(dateText('2019-11-22')).toBe('22 Nov 2019')
    expect(dateText('December 15, 2015')).toBe('15 Dec 2015')
    expect(dateText(null)).toBeNull()
    expect(dateText('soon')).toBeNull()
  })
})

describe('shipRows', () => {
  it('joins the three API lists and tags each row with its kind', () => {
    const rows = shipRows({
      lti_ships: [ship({ ship_name: 'A', is_lifetime: true })],
      non_lti_ships: [ship({ ship_name: 'B', duration_months: 6 })],
      unknown_ships: [ship({ ship_name: 'C' })],
    })
    expect(rows.map((r) => [r.ship_name, r.kind])).toEqual([['A', 'lifetime'], ['B', 'limited'], ['C', 'unknown']])
    expect(new Set(rows.map((r) => r.key)).size).toBe(3)
  })

  it('leaves out a row with no ship name and logs it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(shipRows({ lti_ships: [ship({ ship_name: '' })], non_lti_ships: [], unknown_ships: [] })).toEqual([])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('copes with a missing summary', () => {
    expect(shipRows(undefined)).toEqual([])
  })
})

describe('readFilters and matches', () => {
  const p = (q) => new URLSearchParams(q)
  it('keeps the old lti and warbond values', () => {
    expect(readFilters(p('lti=lti&warbond=warbond&q=car'))).toEqual({ kind: 'lifetime', warbond: 'warbond', q: 'car' })
    expect(readFilters(p('lti=nonlti'))).toMatchObject({ kind: 'limited' })
    expect(readFilters(p('lti=unknown'))).toMatchObject({ kind: 'unknown' })
    expect(readFilters(p('lti=nonsense&warbond=odd'))).toEqual({ kind: 'all', warbond: 'all', q: '' })
  })

  it('matches search across ship, custom name and pledge', () => {
    const row = { ...ship({ custom_name: 'Jean-Luc', pledge_name: 'Package - Explorer' }), kind: 'limited' }
    const f = { kind: 'all', warbond: 'all', q: '' }
    expect(matches(row, { ...f, q: 'jean' })).toBe(true)
    expect(matches(row, { ...f, q: 'explorer' })).toBe(true)
    expect(matches(row, { ...f, q: 'idris' })).toBe(false)
    expect(matches(row, { ...f, kind: 'lifetime' })).toBe(false)
    expect(matches(row, { ...f, warbond: 'warbond' })).toBe(false)
    expect(matches(row, { ...f, warbond: 'nonwarbond' })).toBe(true)
  })
})

describe('groupShips', () => {
  it('orders lifetime by name, limited shortest cover first, unknown last', () => {
    const rows = [
      { ...ship({ ship_name: 'Zeus', is_lifetime: true }), kind: 'lifetime' },
      { ...ship({ ship_name: 'Apollo', is_lifetime: true }), kind: 'lifetime' },
      { ...ship({ ship_name: 'Long', duration_months: 120 }), kind: 'limited' },
      { ...ship({ ship_name: 'Odd', insurance_label: 'Standard' }), kind: 'limited' },
      { ...ship({ ship_name: 'Short', duration_months: 6 }), kind: 'limited' },
      { ...ship({ ship_name: 'Mystery' }), kind: 'unknown' },
    ]
    const groups = groupShips(rows)
    expect(groups.map((g) => g.kind)).toEqual(['lifetime', 'limited', 'unknown'])
    expect(groups[0].ships.map((s) => s.ship_name)).toEqual(['Apollo', 'Zeus'])
    expect(groups[1].ships.map((s) => s.ship_name)).toEqual(['Short', 'Long', 'Odd'])
  })

  it('drops empty groups', () => {
    expect(groupShips([{ ...ship({ is_lifetime: true }), kind: 'lifetime' }]).map((g) => g.kind)).toEqual(['lifetime'])
  })
})
