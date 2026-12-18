import { describe, it, expect } from 'vitest'
import {
  CATEGORIES, readCategory, blueprintName, craftTime, blueprintSummary, blueprintNumbers,
  readListFilters, subFilterOptions, matchBlueprints, savedBuildEntries, compareRows,
  elementIndex, materialRows, placeRows, sharedPlaceRows, acquisitionRows, resourceLabel,
} from './blueprintFacts'
import { SUB_FILTERS } from './v2/blueprintCategory'

const RIFLE = {
  id: 1, uuid: 'u-rifle', type: 'weapons', sub_type: 'rifle', tag: 'BP_CRAFT_behr_rifle_ballistic_01',
  name: 'P4-AR Rifle', craft_time_seconds: 270,
  base_stats: { item_name: 'P4-AR Rifle', damage: 72.99, dps: 304.12, rounds_per_minute: 250, effective_range: 2702.96 },
  slots: [
    { name: 'Barrel', resource_name: 'Iron', quantity: 0.07, min_quality: 0, slot_type: 'resource',
      modifiers: [{ key: 'weapon_firerate', name: 'Fire Rate', modifier_at_end: 1.2 }] },
    { name: 'Stock', resource_name: 'Pressurized_Ice', quantity: 1.5, min_quality: 500, slot_type: 'resource', modifiers: [] },
  ],
}
const PLATE = {
  id: 2, uuid: 'u-plate', type: 'armour', sub_type: 'combat', name: 'ADP Core',
  craft_time_seconds: 60,
  base_stats: { item_name: 'ADP Core', armour_weight: 'Heavy', resist_physical: 0.6, resist_energy: 0.6, resist_stun: 0.4 },
  slots: [],
}
const MAG = {
  id: 3, uuid: 'u-mag', type: 'ammo', sub_type: 'ballistic', name: 'A03 Sniper Rifle Magazine (15 cap)',
  craft_time_seconds: 30, base_stats: { item_name: 'A03 Sniper Rifle', ammo_capacity: 15, dps: 159 },
  slots: [{ name: 'Casing', resource_name: 'Tin', quantity: 0.01, min_quality: 0, slot_type: 'resource', modifiers: [] }],
}
const CANNON = {
  id: 4, uuid: 'u-cannon', type: 'weapons', sub_type: 'ballistic', tag: 'BP_CRAFT_KBAR_BallisticCannon_S2',
  name: '10-Series Greatsword Cannon', craft_time_seconds: 960,
  base_stats: { item_name: '10-Series Greatsword Cannon', ship_size: 2, damage_type: 'Physical', dps: 304 },
  slots: [],
}
const COOLER = { id: 5, uuid: 'u-cool', type: 'cooler', tag: 'BP_CRAFT_COOL_S01', name: 'Bracer', craft_time_seconds: null, base_stats: null, slots: [] }

describe('categories', () => {
  it('lists the five categories in sentence case', () => {
    expect(CATEGORIES.map((c) => c.label)).toEqual(['FPS weapons', 'Armour', 'Ammo', 'Ship weapons', 'Ship components'])
  })

  it('takes the category from the address, then the last one used, then FPS weapons', () => {
    expect(readCategory('ship_weapon', 'fps_armour')).toBe('ship_weapon')
    expect(readCategory(null, 'fps_armour')).toBe('fps_armour')
    expect(readCategory(null, null)).toBe('fps_weapon')
    expect(readCategory('nonsense', null)).toBe('fps_weapon')
  })

  it('reads the old category names in an address or the saved choice', () => {
    expect(readCategory('armour', null)).toBe('fps_armour')
    expect(readCategory(null, 'ammo')).toBe('fps_ammo')
  })
})

describe('naming and summary', () => {
  it('names an ammo blueprint after the magazine, not the gun it fits', () => {
    expect(blueprintName(MAG)).toBe('A03 Sniper Rifle Magazine (15 cap)')
    expect(blueprintName({ name: 'X', base_stats: null })).toBe('X')
  })

  it('reads craft time in minutes and seconds', () => {
    expect(craftTime(270)).toBe('4 min 30 s')
    expect(craftTime(960)).toBe('16 min')
    expect(craftTime(45)).toBe('45 s')
    expect(craftTime(null)).toBeNull()
    expect(craftTime(Number.NaN)).toBeNull()
  })

  it('sums up what a blueprint is and how many materials it takes', () => {
    expect(blueprintSummary(RIFLE)).toBe('Rifle, 2 materials')
    expect(blueprintSummary(CANNON)).toBe('Size 2, physical, no materials listed')
    expect(blueprintSummary(MAG)).toBe('For the A03 Sniper Rifle, 1 material')
    expect(blueprintSummary(COOLER)).toBe('Cooler, size 1, no materials listed')
    expect(blueprintSummary(PLATE)).toBe('Combat, heavy, no materials listed')
  })
})

describe('key numbers', () => {
  it('gives a weapon its damage, rate of fire and range, from base to best quality, and the craft time', () => {
    expect(blueprintNumbers(RIFLE)).toEqual([
      { label: 'DPS', value: '304.1–365' },
      { label: 'Rounds a minute', value: '250–300' },
      { label: 'Range', value: '2,703', unit: 'm' },
      { label: 'Craft time', value: '4 min 30 s' },
    ])
  })

  it('gives armour its resistances the way the item page reads them', () => {
    expect(blueprintNumbers(PLATE)).toEqual([
      { label: 'Physical', value: '40', unit: '%' },
      { label: 'Energy', value: '40', unit: '%' },
      { label: 'Stun', value: '60', unit: '%' },
      { label: 'Craft time', value: '1 min' },
    ])
  })

  it("gives ammo its rounds, not the gun's damage", () => {
    expect(blueprintNumbers(MAG)).toEqual([
      { label: 'Rounds', value: '15' },
      { label: 'Craft time', value: '30 s' },
    ])
  })

  it('leaves out what a blueprint has no figure for', () => {
    expect(blueprintNumbers(COOLER)).toEqual([])
  })
})

describe('list filters', () => {
  const params = (s) => new URLSearchParams(s)

  it('reads search, show and the sub-type filters from the address', () => {
    expect(readListFilters(params('q=p4&state=owned&f_fps_weapon_subtype=rifle'))).toEqual({
      q: 'p4', show: 'owned', sub: { fps_weapon_subtype: 'rifle' },
    })
    expect(readListFilters(params('state=bogus'))).toEqual({ q: '', show: 'all', sub: {} })
  })

  it('offers each sub-type with its count, in the order players expect', () => {
    const list = [RIFLE, { ...RIFLE, id: 9, sub_type: 'pistol' }, { ...RIFLE, id: 10 }]
    expect(subFilterOptions(list, SUB_FILTERS.fps_weapon[0])).toEqual([
      { value: 'rifle', label: 'Rifle', count: 2 },
      { value: 'pistol', label: 'Pistol', count: 1 },
    ])
  })

  it('shows sizes as words a player reads', () => {
    expect(subFilterOptions([CANNON], SUB_FILTERS.ship_weapon[0])).toEqual([{ value: '2', label: 'Size 2', count: 1 }])
  })

  it('matches by category, search, sub-type and what the player marked', () => {
    const all = [RIFLE, PLATE, MAG, CANNON, COOLER]
    const none = new Set()
    const f = (o) => ({ q: '', show: 'all', sub: {}, ...o })
    const axes = SUB_FILTERS.fps_weapon
    expect(matchBlueprints(all, 'fps_weapon', f({}), axes, {}).map((b) => b.id)).toEqual([1])
    expect(matchBlueprints(all, 'ship_weapon', f({}), SUB_FILTERS.ship_weapon, {}).map((b) => b.id)).toEqual([4])
    expect(matchBlueprints(all, 'fps_weapon', f({ q: 'nope' }), axes, {})).toEqual([])
    expect(matchBlueprints(all, 'fps_weapon', f({ sub: { fps_weapon_subtype: 'pistol' } }), axes, {})).toEqual([])
    expect(matchBlueprints(all, 'fps_weapon', f({ show: 'owned' }), axes, { owned: none })).toEqual([])
    expect(matchBlueprints(all, 'fps_weapon', f({ show: 'wishlist' }), axes, { wishlist: new Set(['u-rifle']) })).toHaveLength(1)
  })

  it('lists each saved build in the category as its own entry, found by its name too', () => {
    const items = [
      { blueprint_uuid: 'u-rifle', builds: [{ id: 7, name: 'Full Send', quality_config: {} }, { id: 8, name: 'Quiet', quality_config: {} }] },
      { blueprint_uuid: 'u-plate', has_quality_config: true, nickname: 'Old', quality_config: {} },
    ]
    const byUuid = new Map([[RIFLE.uuid, RIFLE], [PLATE.uuid, PLATE]])
    const f = { q: '', show: 'sim', sub: {} }
    const rifles = savedBuildEntries(items, byUuid, 'fps_weapon', f, SUB_FILTERS.fps_weapon)
    expect(rifles.map((e) => e.build.name)).toEqual(['Full Send', 'Quiet'])
    expect(savedBuildEntries(items, byUuid, 'fps_weapon', { ...f, q: 'quiet' }, SUB_FILTERS.fps_weapon)).toHaveLength(1)
    const plates = savedBuildEntries(items, byUuid, 'fps_armour', f, SUB_FILTERS.fps_armour)
    expect(plates[0].build).toMatchObject({ name: 'Old', legacy: true })
  })
})

describe('compare', () => {
  it('lines up the same figures for each blueprint and marks the best', () => {
    const other = { ...RIFLE, id: 6, name: 'Slow Rifle', craft_time_seconds: 600, base_stats: { dps: 100, rounds_per_minute: 100, effective_range: 50 }, slots: [] }
    const rows = compareRows([RIFLE, other])
    expect(rows.map((r) => r.label)).toEqual(['DPS', 'Rounds a minute', 'Range', 'Craft time', 'Materials'])
    expect(rows[0]).toMatchObject({ values: ['304.1–365', '100'], best: 0 })
    expect(rows[3]).toMatchObject({ values: ['4 min 30 s', '10 min'], best: 0 })
    expect(rows[4]).toMatchObject({ values: ['Iron, Pressurized ice', null], best: null })
  })
})

const ELEMENTS = [
  { id: 2301, class_name: 'iron_ore' }, { id: 2302, class_name: 'aluminium_ore' },
  { id: 2320, class_name: 'quantainium_raw' }, { id: 2330, class_name: 'minableelement_fps_hadanite' },
]
const MINING_LOCATIONS = [{ id: 51, name: 'HPP_Stanton2b' }, { id: 52, name: 'Pyro 5c' }]
const LOCS = {
  Iron: [
    { location: 'HPP_Stanton2b', system: 'Stanton', rock_tier: 'Common', quality: { min_quality: 0, max_quality: 600, mean: 300, stddev: 100 } },
    { location: 'Pyro 5c', system: 'Pyro', rock_tier: 'Uncommon', quality: { min_quality: 501, max_quality: 1000, mean: 700, stddev: 150 } },
    { location: 'Pyro 5c', system: 'Pyro', rock_tier: 'Uncommon', quality: { min_quality: 501, max_quality: 1000, mean: 700, stddev: 150 } },
    { location: 'Nowhere', system: 'Nyx', rock_tier: 'Ground', quality: null },
  ],
  Tin: [{ location: 'Pyro 5c', system: 'Pyro', rock_tier: 'Rare', quality: null }],
}

describe('what it needs', () => {
  it('names a material the way a player reads it', () => {
    expect(resourceLabel('Pressurized_Ice')).toBe('Pressurized ice')
    expect(resourceLabel('Saldynium (Ore)')).toBe('Saldynium (Ore)')
  })

  it('lists each material with its part, quality and amount, linked to its mining page when known', () => {
    const idx = elementIndex(ELEMENTS)
    expect(materialRows(RIFLE.slots, idx)).toEqual([
      { key: '0:Barrel', label: 'Iron', detail: 'Barrel. Affects fire rate', value: '7 cSCU', to: '/mining/element/2301' },
      { key: '1:Stock', label: 'Pressurized ice', detail: 'Stock. Quality 500 or better', value: '1.5 SCU', to: undefined },
    ])
  })

  it('drops the colon some of the game\'s part names end with', () => {
    const rows = materialRows([{ name: 'Stock:', resource_name: 'Iron', quantity: 0.04, slot_type: 'resource', modifiers: [] }], null)
    expect(rows[0].detail).toBe('Stock')
  })

  it('matches mining names that are spelt differently', () => {
    const idx = elementIndex(ELEMENTS)
    const rows = materialRows([
      { name: 'A', resource_name: 'Aluminum', quantity: 1, slot_type: 'resource', modifiers: [] },
      { name: 'B', resource_name: 'Quantanium', quantity: 1, slot_type: 'resource', modifiers: [] },
      { name: 'C', resource_name: 'Hadanite', quantity: 2, slot_type: 'item', modifiers: [] },
    ], idx)
    expect(rows.map((r) => r.to)).toEqual(['/mining/element/2302', '/mining/element/2320', '/mining/element/2330'])
    expect(rows[2].value).toBe('2')
  })

  it('lists the places to mine a material once each, best quality first, linked when the place is known', () => {
    expect(placeRows(LOCS.Iron, MINING_LOCATIONS)).toEqual([
      { key: 'Pyro 5c', label: 'Pyro 5c', to: '/mining/location/52', detail: 'Pyro, uncommon rock, quality 501 to 1,000' },
      { key: 'HPP_Stanton2b', label: 'Daymar', to: '/mining/location/51', detail: 'Stanton, common rock, quality 0 to 600' },
      { key: 'Nowhere', label: 'Nowhere', to: undefined, detail: 'Nyx, ground deposit' },
    ])
  })

  it('finds the places that have several of the materials, most first', () => {
    const slots = [{ resource_name: 'Iron' }, { resource_name: 'Tin' }, { resource_name: 'Gold' }]
    expect(sharedPlaceRows(slots, LOCS, MINING_LOCATIONS)).toEqual([
      { key: 'Pyro 5c', label: 'Pyro 5c', to: '/mining/location/52', detail: 'Iron and Tin', value: '2 of 3' },
    ])
    expect(sharedPlaceRows([{ resource_name: 'Iron' }], LOCS, MINING_LOCATIONS)).toEqual([])
  })
})

describe('how to get it', () => {
  it('links each mission that awards the blueprint', () => {
    const bp = { acquisition: [{ generator_key: 'headhunters', display_name: 'Headhunters', mission_type: 'Bounty' }, { generator_key: null }] }
    expect(acquisitionRows(bp)).toEqual([
      { key: 'headhunters', label: 'Headhunters', to: '/missions/headhunters', detail: 'Bounty' },
    ])
    expect(acquisitionRows({})).toEqual([])
  })
})
