// What /mining lists (UX overhaul plan 35). Pure rules.
import { describe, it, expect, vi } from 'vitest'
import {
  elementRows, locationRows, equipmentRows, compositionRows, refiningRows,
  filterElements, filterLocations, filterEquipment, filterCompositions, miningOptions, chosen, elementMethod, compositionName,
} from './miningList'

const comp = (o) => ({ id: 1, uuid: 'c-iron', name: 'Asteroid (M-Type)', slug: 's', class_name: 'Asteroid_MType_Iron', rock_type: 'asteroid_mtype', composition_json: '[]', ...o })
const DATA = {
  elements: [
    { id: 10, name: 'Iron Ore', class_name: 'iron_ore', category: 'Ore', instability: 350, resistance: 0.5 },
    { id: 11, name: 'Quantainium Raw', class_name: 'quantainium_raw', category: 'Volatile', instability: 900, resistance: 0.95 },
    { id: 12, name: 'Minableelement Fps Hadanite', class_name: 'minableelement_fps_hadanite', category: 'Other', instability: null, resistance: 0.2 },
    { id: 13, name: 'Minableelement Groundvehicle Beradom', class_name: 'minableelement_groundvehicle_beradom', category: 'Other' },
  ],
  compositions: [
    comp({ uuid: 'c-iron', composition_json: JSON.stringify([
      { element: 'iron_ore', min_pct: 20, max_pct: 60, probability: 1 },
      { element: 'quantainium_raw', min_pct: 1, max_pct: 5, probability: 0.25 },
    ]) }),
    comp({ id: 2, uuid: 'c-had', name: 'Hadanite (Gem)', class_name: 'HadaniteDeposit_Hadanite', rock_type: 'fps', composition_json: JSON.stringify([{ element: 'minableelement_fps_hadanite', min_pct: 100, max_pct: 100, probability: 1 }]) }),
    comp({ id: 3, uuid: 'c-test', name: 'TestCompositionPreset_Agricium', rock_type: 'test' }),
    comp({ id: 4, uuid: 'c-unk', name: 'Thing', rock_type: 'unknown' }),
    comp({ id: 5, uuid: 'c-salv', name: 'Salvage_Hull', rock_type: 'asteroid_ship' }),
  ],
  locations: [
    { id: 1, name: 'HPP_Pyro_AkiroCluster', system: 'Pyro', location_type: 'belt', deposits: JSON.stringify([{ rock_composition_uuid: 'c-iron' }, { rock_composition_uuid: null }]) },
    { id: 2, name: 'Daymar', system: 'Stanton', location_type: 'planet', deposits: JSON.stringify([{ rock_composition_uuid: 'c-had' }, { rock_composition_uuid: 'c-iron' }]) },
    { id: 3, name: 'Empty Place', system: 'Nyx', location_type: 'surface', deposits: null },
  ],
  lasers: [{ id: 7, name: 'Arbor MH1', size: 1, manufacturer: 'Greycat', beam_dps: 1890.4, module_slots: 1, mod_resistance: 0.25, render: { hash: 'm1m1m1m1m1m1m1m1' } }],
  modules: [{ id: 3, name: 'Brandt Module', type: 'active', size: 1, charges: 5, mod_instability: -0.35, render: null }],
  gadgets: [{ id: 5, name: 'OptiMax', size: null, mod_optimal_window_size: 0.4, render: null }],
  refining: [
    { id: 2, name: 'Dinyx Solventation', speed: 'Slow', quality: 'Careful' },
    { id: 1, name: 'Cormack Method', speed: 'Normal', quality: 'Wasteful' },
  ],
}

describe('elementMethod', () => {
  it('names how an element is mined', () => {
    expect(elementMethod('minableelement_fps_hadanite')).toBe('Hand mining')
    expect(elementMethod('minableelement_groundvehicle_beradom')).toBe('Vehicle mining')
    expect(elementMethod('iron_ore')).toBe('Ship mining')
  })
})

describe('elementRows', () => {
  const rows = elementRows(DATA)
  const iron = rows.find((r) => r.id === 10)

  it('names elements without the internal prefix, by name', () => {
    expect(rows.map((r) => r.name)).toEqual(['Beradom', 'Hadanite', 'Iron Ore', 'Quantainium Raw'])
  })

  it('finds where an element is through the places\' rock types', () => {
    expect(iron.places.map((p) => p.name)).toEqual(['Akiro Cluster', 'Daymar'])
    expect(iron.systems).toEqual(['Pyro', 'Stanton'])
    expect(rows.find((r) => r.id === 13).places).toEqual([])
  })

  it('is a row that links to the element page', () => {
    expect(iron.item).toEqual({
      key: '10', label: 'Iron Ore', to: '/mining/element/10',
      detail: 'Ore, ship mining. At 2 places in Pyro and Stanton',
      values: [{ label: 'Instability', value: '350' }, { label: 'Resistance', value: '+50%' }],
    })
  })

  it('gives resistance its sign, as it changes the rock\'s', () => {
    const rows2 = elementRows({ elements: [{ id: 1, name: 'Aluminium Ore', class_name: 'aluminium_ore', category: 'Ore', instability: 0, resistance: -0.4 }] })
    expect(rows2[0].item.values).toEqual([{ label: 'Instability', value: '0' }, { label: 'Resistance', value: '−40%' }])
  })

  it('leaves out a value it does not have', () => {
    const had = rows.find((r) => r.id === 12)
    expect(had.item.values).toEqual([{ label: 'Resistance', value: '+20%' }])
    expect(had.item.detail).toBe('Other, hand mining. At 1 place in Stanton')
    expect(rows.find((r) => r.id === 13).item.detail).toBe('Other, vehicle mining. No known place')
  })
})

describe('locationRows', () => {
  const rows = locationRows(DATA)
  it('names places in words and lists what they hold, richest first', () => {
    const daymar = rows.find((r) => r.id === 2)
    expect(daymar.elements).toEqual(['Hadanite', 'Iron Ore', 'Quantainium Raw'])
    expect(daymar.item).toEqual({ key: '2', label: 'Daymar', to: '/mining/location/2', detail: 'Stanton, planet. Hadanite, Iron Ore and Quantainium Raw' })
  })
  it('says when a place lists nothing known', () => {
    expect(rows.find((r) => r.id === 3).item.detail).toBe('Nyx, surface. No known elements')
    expect(rows.find((r) => r.id === 1).item.label).toBe('Akiro Cluster')
    expect(rows.find((r) => r.id === 1).item.detail).toBe('Pyro, asteroid belt. Iron Ore and Quantainium Raw')
  })
  it('sorts by system, then name', () => {
    expect(rows.map((r) => r.id)).toEqual([3, 1, 2])
  })
})

describe('equipmentRows', () => {
  const rows = equipmentRows(DATA)
  it('makes a tile for each laser, module and gadget, linked to its page', () => {
    expect(rows.map((r) => r.to)).toEqual(['/mining/laser/7', '/mining/module/3', '/mining/gadget/5'])
  })
  it('gives the render, maker and key numbers', () => {
    const laser = rows[0]
    expect(laser.src).toBe('https://renders.scbridge.app/m1m1m1m1m1m1m1m1/512.webp')
    expect(laser.maker).toBe('Greycat')
    expect(laser.note).toBe('Laser, size 1. Resistance +25%')
    expect(laser.numbers).toEqual([{ label: 'Mining power', value: '1,890' }, { label: 'Module slots', value: 1 }])
  })
  it('describes modules and gadgets', () => {
    expect(rows[1].note).toBe('Active module, size 1. Instability -35%')
    expect(rows[1].numbers).toEqual([{ label: 'Uses', value: 5 }])
    expect(rows[1].src).toBeNull()
    expect(rows[2].note).toBe('Gadget. Optimal Window +40%')
  })
})

describe('compositionRows', () => {
  const rows = compositionRows(DATA)
  it('leaves out test, unknown and salvage rock types', () => {
    expect(rows.map((r) => r.id)).toEqual([1, 2])
  })
  it('names the rock type and its elements with their share and chance', () => {
    expect(rows[0]).toMatchObject({ name: 'Asteroid (M-Type)', rockType: 'M-Type Asteroid' })
    expect(rows[0].elements).toEqual([
      { key: '0', name: 'Iron Ore', to: '/mining/element/10', share: '20–60%', chance: '100%', quality: null },
      { key: '1', name: 'Quantainium Raw', to: '/mining/element/11', share: '1–5%', chance: '25%', quality: null },
    ])
    expect(rows[0].scaled).toBe(false)
  })
  it('tells variants of one rock family apart by their class name', () => {
    expect(compositionName({ name: 'Asteroid (C-Type)', class_name: 'Asteroid_CType' })).toBe('Asteroid (C-Type)')
    expect(compositionName({ name: 'Asteroid (C-Type)', class_name: 'Asteroid_CType_Aluminium' })).toBe('Asteroid (C-Type), Aluminium')
    expect(compositionName({ name: 'Tin (Ore)', class_name: 'CommonShipMineables_Tin' })).toBe('Tin (Ore)')
    expect(compositionName({ name: 'Quartzite Deposit', class_name: 'QuartziteDeposit_Quartz' })).toBe('Quartzite Deposit, Quartz')
    expect(compositionName({ name: 'Aphorite', class_name: 'FPS_Composition_VLKLimpet' })).toBe('Aphorite, VLK Limpet')
    expect(compositionName({ name: null, class_name: 'GneissDeposit' })).toBe('Gneiss Deposit')
  })

  it('keeps both parts of an element a rock lists twice, told apart by quality scale', () => {
    const [row] = compositionRows({ elements: [], compositions: [comp({ composition_json: JSON.stringify([
      { element: 'agricium_ore', min_pct: 9.7, max_pct: 15.7, probability: 1, quality_scale: 1 },
      { element: 'agricium_ore', min_pct: 24.3, max_pct: 74.3, probability: 1, quality_scale: 0.49 },
    ]) })] })
    expect(row.scaled).toBe(true)
    expect(row.elements.map((e) => [e.key, e.share, e.quality])).toEqual([['0', '9.7–15.7%', '×1'], ['1', '24.3–74.3%', '×0.49']])
  })

  it('names how each kind of rock is mined, not as salvage', () => {
    const rows = compositionRows({ elements: [], compositions: [
      comp({ id: 1, name: 'Gold (Ore)', class_name: 'RareShipMineablesAsteroid_Gold', rock_type: 'asteroid_ship' }),
      comp({ id: 2, name: 'Tin (Ore)', class_name: 'CommonShipMineables_Tin', rock_type: 'surface_ship' }),
      comp({ id: 3, name: 'Beradom', class_name: 'GroundVehicle_Composition_BeradomDeposit', rock_type: 'ground_vehicle' }),
      comp({ id: 4, name: 'Hadanite', class_name: 'FPS_Composition_HadaniteDeposit', rock_type: 'fps' }),
    ] })
    expect(rows.map((r) => r.rockType)).toEqual(['Vehicle mining', 'Asteroid, ship mining', 'Hand mining', 'Surface, ship mining'])
  })

  it('keeps a name nothing else of its kind shares as it is', () => {
    const rows = compositionRows({ elements: [], compositions: [
      comp({ id: 1, name: 'Hadanite', class_name: 'FPS_Composition_HadaniteDeposit', rock_type: 'fps' }),
      comp({ id: 2, name: 'Asteroid (C-Type)', class_name: 'Asteroid_CType_Iron', rock_type: 'asteroid_ctype' }),
      comp({ id: 3, name: 'Asteroid (C-Type)', class_name: 'Asteroid_CType_Tin', rock_type: 'asteroid_ctype' }),
      comp({ id: 4, name: 'Aphorite', class_name: 'FPS_Composition_template', rock_type: 'fps' }),
    ] })
    expect(rows.map((r) => r.name)).toEqual(['Asteroid (C-Type), Iron', 'Asteroid (C-Type), Tin', 'Hadanite'])
  })

  it('skips broken element data and says so', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const [row] = compositionRows({ elements: [], compositions: [comp({ composition_json: 'not json' })] })
    expect(row.elements).toEqual([])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})

describe('refiningRows', () => {
  it('lists processes by name', () => {
    expect(refiningRows(DATA).map((r) => r.name)).toEqual(['Cormack Method', 'Dinyx Solventation'])
  })
})

describe('filters', () => {
  const opts = miningOptions(DATA)
  it('offers what the data has', () => {
    expect(opts.systems.map((o) => o.value)).toEqual(['all', 'Nyx', 'Pyro', 'Stanton'])
    expect(opts.categories.map((o) => o.label)).toEqual(['Any category', 'Ore', 'Other', 'Volatile'])
    expect(opts.locationTypes.map((o) => o.label)).toEqual(['Any kind of place', 'Asteroid belt', 'Planet', 'Surface'])
    expect(opts.sizes.map((o) => o.value)).toEqual(['all', '1'])
  })

  it('takes an old address value in any case, or any when unknown', () => {
    expect(chosen(opts.categories, 'ore')).toBe('Ore')
    expect(chosen(opts.categories, 'raw')).toBe('all')
    expect(chosen(opts.systems, 'stanton')).toBe('Stanton')
  })

  it('filters elements by system, category and search', () => {
    const rows = elementRows(DATA)
    expect(filterElements(rows, { system: 'Pyro', type: 'all', q: '' }).map((r) => r.id)).toEqual([10, 11])
    expect(filterElements(rows, { system: 'all', type: 'Volatile', q: '' }).map((r) => r.id)).toEqual([11])
    expect(filterElements(rows, { system: 'all', type: 'all', q: 'hada' }).map((r) => r.id)).toEqual([12])
  })

  it('filters places by system, kind and search, including what they hold', () => {
    const rows = locationRows(DATA)
    expect(filterLocations(rows, { system: 'all', type: 'planet', q: '' }).map((r) => r.id)).toEqual([2])
    expect(filterLocations(rows, { system: 'all', type: 'all', q: 'quantainium' }).map((r) => r.id)).toEqual([1, 2])
  })

  it('filters equipment by kind, size and search, including the maker', () => {
    const rows = equipmentRows(DATA)
    expect(filterEquipment(rows, { type: 'module', size: 'all', q: '' }).map((r) => r.id)).toEqual([3])
    expect(filterEquipment(rows, { type: 'all', size: '1', q: '' }).map((r) => r.id)).toEqual([7, 3])
    expect(filterEquipment(rows, { type: 'all', size: 'all', q: 'greycat' }).map((r) => r.id)).toEqual([7])
  })

  it('searches rock types by name, kind and element', () => {
    const rows = compositionRows(DATA)
    expect(filterCompositions(rows, { q: 'hadanite' }).map((r) => r.id)).toEqual([2])
    expect(filterCompositions(rows, { q: 'quantainium' }).map((r) => r.id)).toEqual([1])
  })
})
