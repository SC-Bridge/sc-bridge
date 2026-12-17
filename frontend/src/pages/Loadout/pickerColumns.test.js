import { describe, it, expect } from 'vitest'
import {
  pickerColumns, defaultSort, sortOptions, filterParts, sortParts, availability, resolvedType, cells,
} from './pickerColumns'

describe('pickerColumns', () => {
  it('names each weapon column in full words', () => {
    expect(pickerColumns('weapon').map((c) => c.label)).toEqual(['DPS', 'Alpha', 'Fire rate', 'Range', 'Ammo', 'Power draw'])
  })

  it('formats quantum drive figures in the units the extractor writes, with no range', () => {
    const qd = { quantum_speed: 161000000, spool_time: 4.4, fuel_rate: 0.01862, quantum_range: 123456 }
    const out = cells(qd, pickerColumns('quantum_drive'))
    expect(out.map((c) => [c.label, c.value])).toEqual([['Speed', '1.61 Mm/s'], ['Fuel rate', '0.01862'], ['Spool time', '4.4 s']])
  })

  it('shows shield regen delay in seconds, not thousandths', () => {
    const out = cells({ regen_delay: 5 }, pickerColumns('shield'))
    expect(out.find((c) => c.label === 'Regen delay').value).toBe('5 s')
  })

  it('leaves out a figure the part does not have', () => {
    const out = cells({ dps: 545.6 }, pickerColumns('weapon'))
    expect(out.find((c) => c.label === 'DPS').value).toBe('545.6')
    expect(out.find((c) => c.label === 'Alpha').value).toBeNull()
  })

  it('uses the same columns for mining lasers and salvage heads as for guns, and none for unknown types', () => {
    expect(pickerColumns('mining_laser')).toBe(pickerColumns('weapon'))
    expect(pickerColumns('salvage_head')).toBe(pickerColumns('weapon'))
    expect(pickerColumns('mystery')).toEqual([])
  })
})

describe('defaultSort and sortOptions', () => {
  it('sorts guns by DPS, highest first, and unknown types by name', () => {
    expect(defaultSort('weapon')).toBe('dps:desc')
    expect(defaultSort('mystery')).toBe('name:asc')
  })

  it('offers each column both ways plus name', () => {
    const opts = sortOptions(pickerColumns('cooler'))
    expect(opts.map((o) => o.label)).toEqual([
      'Name, A to Z', 'Name, Z to A',
      'Cooling, highest first', 'Cooling, lowest first',
      'Max temperature, highest first', 'Max temperature, lowest first',
    ])
    expect(opts[2].value).toBe('cooling_rate:desc')
  })
})

const PARTS = [
  { id: 1, name: 'Attrition-3', manufacturer_name: 'Hurston Dynamics', size: 3, dps: 500, damage_type: 'Energy' },
  { id: 2, name: 'Mantis GT-220', manufacturer_name: 'Gallenson Tactical Systems', size: 3, dps: 850, damage_type: 'Ballistic' },
  { id: 3, name: 'Attrition-2', manufacturer_name: 'Hurston Dynamics', size: 2, dps: 300, damage_type: 'Energy' },
  { id: 4, name: 'Odd', manufacturer_name: null, size: 3, dps: null, damage_type: null },
]

describe('filterParts', () => {
  it('hides smaller sizes unless asked', () => {
    expect(filterParts(PARTS, { maxSize: 3 }).map((p) => p.id)).toEqual([1, 2, 4])
    expect(filterParts(PARTS, { maxSize: 3, showSmaller: true }).map((p) => p.id)).toEqual([1, 2, 3, 4])
  })

  it('matches text on name or maker, and filters by maker and damage type', () => {
    expect(filterParts(PARTS, { maxSize: 3, showSmaller: true, text: 'gallenson' }).map((p) => p.id)).toEqual([2])
    expect(filterParts(PARTS, { maxSize: 3, showSmaller: true, maker: 'Hurston Dynamics' }).map((p) => p.id)).toEqual([1, 3])
    expect(filterParts(PARTS, { maxSize: 3, damage: 'Ballistic' }).map((p) => p.id)).toEqual([2])
  })
})

describe('sortParts', () => {
  it('sorts numbers either way with missing values last', () => {
    expect(sortParts(PARTS, 'dps', 'desc').map((p) => p.id)).toEqual([2, 1, 3, 4])
    expect(sortParts(PARTS, 'dps', 'asc').map((p) => p.id)).toEqual([3, 1, 2, 4])
  })

  it('sorts names alphabetically and does not change the input', () => {
    const before = PARTS.map((p) => p.id)
    expect(sortParts(PARTS, 'name', 'asc').map((p) => p.name)).toEqual(['Attrition-2', 'Attrition-3', 'Mantis GT-220', 'Odd'])
    expect(PARTS.map((p) => p.id)).toEqual(before)
  })
})

describe('availability', () => {
  it('says where the player can get the part', () => {
    expect(availability({ in_collection: 1 })).toBe('In your collection')
    expect(availability({ on_ships: [{ ship_name: 'Gladius', custom_name: 'Blade' }] })).toBe('On Blade')
    expect(availability({ shops: [{ buy_price: 12000 }, { buy_price: 9000 }] })).toBe('9,000 aUEC')
    expect(availability({ shops: [{ buy_price: null }] })).toBe('Sold in shops')
    expect(availability({ shops: [] })).toBe('Not sold')
  })
})

describe('resolvedType', () => {
  it('reads mining and salvage parts as their own kind', () => {
    expect(resolvedType([{ type: 'WeaponMining' }], 'turret')).toBe('mining_laser')
    expect(resolvedType([{ type: 'SalvageHead' }], 'turret')).toBe('salvage_head')
    expect(resolvedType([{ type: 'WeaponGun' }], 'weapon')).toBe('weapon')
    expect(resolvedType([], 'shield')).toBe('shield')
  })
})
