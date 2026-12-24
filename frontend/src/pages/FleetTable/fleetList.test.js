import { describe, it, expect, vi } from 'vitest'
import {
  rowCategory, categoryCounts, shipValue, msrp, packCounts, packOptions, cleanPledgeName,
  filterRows, sortRows, lineup, statusLabel, insuranceLabel, readView, VIEW_KEY,
} from './fleetList'

const ship = (over = {}) => ({ id: 1, vehicle_name: 'Carrack', vehicle_slug: 'carrack', production_status: 'flight_ready', tags: [], ...over })

describe('fleet list rules', () => {
  it('counts each category, with in-production folded into concept', () => {
    const rows = [
      ship(), ship({ production_status: 'in_production' }), ship({ production_status: 'in_concept' }),
      ship({ is_derived_loaner: 1 }), ship({ source: 'ingame' }),
    ]
    expect(rows.map(rowCategory)).toEqual(['flight_ready', 'concept', 'concept', 'loaner', 'ingame'])
    expect(categoryCounts(rows)).toEqual({ all: 5, flight_ready: 1, concept: 2, loaner: 1, ingame: 1 })
  })

  it('reads the value from the pledge row first, then the pledge cost; credits are no value', () => {
    expect(shipValue(ship({ current_value_cents: 123456 }))).toEqual({ display: '$1,235', numeric: 1234.56 })
    expect(shipValue(ship({ pledge_cost: '$290.00 USD' }))).toEqual({ display: '$290', numeric: 290 })
    expect(shipValue(ship({ pledge_cost: '¤15,000 UEC' }))).toEqual({ display: null, numeric: 0 })
    expect(shipValue(ship())).toEqual({ display: null, numeric: 0 })
    expect(msrp(ship({ pledge_price: 50 }))).toEqual({ display: '$50', numeric: 50 })
    expect(msrp(ship())).toEqual({ display: null, numeric: 0 })
  })

  it('names packs of more than one ship, tidied', () => {
    const rows = [
      ship({ id: 1, pledge_id: 'p1', pledge_name: 'Package - Explorer Pack' }),
      ship({ id: 2, pledge_id: 'p1', pledge_name: 'Package - Explorer Pack' }),
      ship({ id: 3, pledge_id: 'p2', pledge_name: 'Standalone Ship - Arrow' }),
    ]
    expect(packCounts(rows).get('p1')).toBe(2)
    expect(packOptions(rows, packCounts(rows))).toEqual([{ value: 'p1', label: 'Explorer Pack' }])
    expect(cleanPledgeName('Upgrade - Cutter to Avenger')).toBe('CCU: Cutter to Avenger')
    expect(cleanPledgeName(null)).toBeNull()
  })

  it('filters by category, words, size, pack and tag', () => {
    const rows = [
      ship({ id: 1, vehicle_name: 'Carrack', custom_name: 'Jean-Luc', size_label: 'large', tags: ['explore'] }),
      ship({ id: 2, vehicle_name: 'Arrow', size_label: 'small', pledge_id: 'p9', production_status: 'in_concept' }),
    ]
    const none = { category: 'all', filter: '', size: 'all', pack: 'all', tag: 'all' }
    expect(filterRows(rows, none)).toHaveLength(2)
    expect(filterRows(rows, { ...none, filter: 'jean' }).map((r) => r.id)).toEqual([1])
    expect(filterRows(rows, { ...none, category: 'concept' }).map((r) => r.id)).toEqual([2])
    expect(filterRows(rows, { ...none, size: 'small' }).map((r) => r.id)).toEqual([2])
    expect(filterRows(rows, { ...none, pack: 'p9' }).map((r) => r.id)).toEqual([2])
    expect(filterRows(rows, { ...none, tag: 'explore' }).map((r) => r.id)).toEqual([1])
  })

  it('sorts by name, value or size in either direction', () => {
    const rows = [
      ship({ id: 1, vehicle_name: 'Carrack', current_value_cents: 60000, size_label: 'large' }),
      ship({ id: 2, vehicle_name: 'Arrow', current_value_cents: 7500, size_label: 'small' }),
    ]
    expect(sortRows(rows, 'vehicle_name', 'asc').map((r) => r.id)).toEqual([2, 1])
    expect(sortRows(rows, 'pledge', 'desc').map((r) => r.id)).toEqual([1, 2])
    expect(sortRows(rows, 'size', 'asc').map((r) => r.id)).toEqual([1, 2])
    expect(rows.map((r) => r.id)).toEqual([1, 2])
  })

  it('reads status and insurance in words', () => {
    expect(statusLabel('flight_ready')).toBe('Flight ready')
    expect(statusLabel('in_concept')).toBe('Concept')
    expect(statusLabel(null)).toBeNull()
    expect(insuranceLabel(ship({ is_lifetime: 1 }))).toBe('Lifetime')
    expect(insuranceLabel(ship({ insurance_label: '120-Month Insurance' }))).toBe('120 months')
    expect(insuranceLabel(ship({ insurance_label: 'Unknown' }))).toBeNull()
  })

  it('keeps the view in the address first, then the stored choice, list by default', () => {
    const store = { getItem: vi.fn(() => null) }
    expect(readView(new URLSearchParams(''), store)).toBe('list')
    expect(readView(new URLSearchParams('view=lineup'), store)).toBe('lineup')
    store.getItem = vi.fn((k) => (k === VIEW_KEY ? 'lineup' : null))
    expect(readView(new URLSearchParams(''), store)).toBe('lineup')
    expect(readView(new URLSearchParams('view=list'), store)).toBe('list')
  })
})

describe('to-scale line-up', () => {
  const side = (mpp, width = 2048) => ({ hash: 'h', width, height: 512, view: 'side', ...(mpp ? { metres_per_pixel: mpp, span_m: width * mpp * 0.96 } : {}) })

  it('sizes every ship on one scale, biggest first, as a share of the biggest', () => {
    const rows = [
      ship({ id: 1, vehicle_name: 'Arrow', vehicle_slug: 'arrow', length: 16, side_render: side(null) }),
      ship({ id: 2, vehicle_name: 'Idris-P', vehicle_slug: 'idris-p', length: 240, side_render: side(0.125) }),
    ]
    const { drawn, missing } = lineup(rows)
    expect(drawn.map((s) => s.name)).toEqual(['Idris-P', 'Arrow'])
    expect(drawn[0].share).toBe(1)
    expect(drawn[1].share).toBeCloseTo(16 / 256)
    expect(drawn[0].lengthText).toBe('245.8 m')
    expect(drawn[1].lengthText).toBe('16 m')
    expect(missing).toEqual([])
  })

  it('lists ships with no side view or no size by name instead, and logs them', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const rows = [
      ship({ id: 1, vehicle_name: 'Arrow', length: 16, side_render: side(null) }),
      ship({ id: 2, vehicle_name: 'Pioneer', length: 200, side_render: null }),
      ship({ id: 3, vehicle_name: 'Mystery', length: null, side_render: side(null) }),
    ]
    const { drawn, missing } = lineup(rows)
    expect(drawn.map((s) => s.name)).toEqual(['Arrow'])
    expect(missing).toEqual(['Mystery', 'Pioneer'])
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })

  it('draws each copy of a ship you own twice', () => {
    const rows = [
      ship({ id: 1, length: 126, side_render: side(null) }),
      ship({ id: 2, length: 126, side_render: side(null) }),
    ]
    expect(lineup(rows).drawn.map((s) => s.key)).toEqual(['1', '2'])
  })
})
