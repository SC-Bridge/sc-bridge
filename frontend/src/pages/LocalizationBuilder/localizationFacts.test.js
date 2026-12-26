import { describe, it, expect, vi } from 'vitest'
import {
  fileSummary, hasAnythingOn, moveItem, shipsToAdd, searchShips, rangeLine, diffCounts, enabledPacks,
} from './localizationFacts'

const PACKS = [
  { name: 'blueprint-pools', label: 'Blueprint Pools' },
  { name: 'material-names', label: 'Material Names' },
]

describe('fileSummary', () => {
  it('says what the file holds, part by part', () => {
    const config = {
      asopEnabled: true,
      labelsVehicleComponents: true,
      labelsFpsWeapons: true,
      enhanceContrabandWarnings: true,
      enabledPacks: ['blueprint-pools'],
    }
    expect(fileSummary(config, 6, PACKS)).toEqual([
      '6 ships in your order at the ASOP terminal',
      'Labels on ship components, FPS weapons',
      'Contraband warnings',
      'Community pack: Blueprint Pools',
    ])
  })

  it('names an order with no ships', () => {
    expect(fileSummary({ asopEnabled: true }, 0, [])).toEqual(['Ship order switched on, with no ships in it yet'])
  })

  it('is empty when nothing is on', () => {
    expect(fileSummary({}, 3, PACKS)).toEqual([])
  })

  it('counts one ship as a ship', () => {
    expect(fileSummary({ asopEnabled: true }, 1, [])[0]).toBe('1 ship in your order at the ASOP terminal')
  })
})

describe('enabledPacks', () => {
  it('leaves out a saved pack that no longer exists', () => {
    expect(enabledPacks({ enabledPacks: ['gone', 'material-names'] }, PACKS).map((p) => p.name)).toEqual(['material-names'])
  })
})

describe('hasAnythingOn', () => {
  it('is false with nothing on and true with any part on', () => {
    expect(hasAnythingOn({})).toBe(false)
    expect(hasAnythingOn({ labelsConsumables: true })).toBe(true)
    expect(hasAnythingOn({ enhanceContractRep: true })).toBe(true)
    expect(hasAnythingOn({ asopEnabled: true })).toBe(true)
  })
})

describe('moveItem', () => {
  it('moves an entry and leaves the original list alone', () => {
    const list = ['a', 'b', 'c']
    expect(moveItem(list, 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(list, 2, 1)).toEqual(['a', 'c', 'b'])
    expect(list).toEqual(['a', 'b', 'c'])
  })

  it('does nothing past either end', () => {
    const list = ['a', 'b']
    expect(moveItem(list, 0, -1)).toBe(list)
    expect(moveItem(list, 1, 2)).toBe(list)
  })
})

describe('shipsToAdd', () => {
  it('lists each kind of ship once, leaving out those already in the order', () => {
    const fleet = [
      { vehicle_id: 1, vehicle_name: 'Carrack' },
      { vehicle_id: 2, vehicle_name: 'Idris' },
      { vehicle_id: 2, vehicle_name: 'Idris' },
      { vehicle_id: 3, vehicle_name: 'Pisces' },
    ]
    expect(shipsToAdd(fleet, [{ vehicleId: 1 }]).map((f) => f.vehicle_id)).toEqual([2, 3])
  })

  it('leaves out and logs an entry with no ship', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(shipsToAdd([{ vehicle_name: '?' }], [])).toEqual([])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})

describe('searchShips', () => {
  const ships = [
    { id: 1, name: 'Gladius', manufacturer_name: 'Aegis Dynamics' },
    { id: 2, name: 'Sabre', manufacturer_name: 'Aegis Dynamics' },
    { id: 3, name: 'Cutlass Black', manufacturer_name: 'Drake' },
  ]

  it('finds by name or maker and skips ships in the order', () => {
    expect(searchShips(ships, 'aegis', [{ vehicleId: 2 }]).map((s) => s.id)).toEqual([1])
    expect(searchShips(ships, 'cut', []).map((s) => s.id)).toEqual([3])
  })

  it('waits for two letters', () => {
    expect(searchShips(ships, 'a', [])).toEqual([])
  })
})

describe('rangeLine', () => {
  it('shows where the page sits in the results', () => {
    expect(rangeLine(0, 50, 4210)).toBe('1–50 of 4,210')
    expect(rangeLine(4200, 50, 4210)).toBe('4,201–4,210 of 4,210')
    expect(rangeLine(0, 50, 0)).toBeNull()
  })
})

describe('diffCounts', () => {
  it('reads the counts in words', () => {
    expect(diffCounts({ added_count: 2, removed_count: 1, changed_count: 1200 })).toBe('2 added, 1 removed, 1,200 changed')
  })
})
