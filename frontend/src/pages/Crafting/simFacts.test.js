import { describe, it, expect } from 'vitest'
import {
  qualityDefaults, simRows, fixedFacts, isSimulatable, simChoices, simCounts,
  savedName, savedSummary, savedCounts, filterSaved, readShow,
} from './simFacts'

const mod = (key, name, start, end) => ({ key, name, start_quality: 0, end_quality: 1000, modifier_at_start: start, modifier_at_end: end })

const RIFLE = {
  id: 1,
  uuid: 'u-rifle',
  tag: 'BP_CRAFT_behr_rifle_01',
  name: 'P4-AR Rifle',
  type: 'weapons',
  sub_type: 'rifle',
  base_stats: {
    damage: 10, rounds_per_minute: 600, dps: 100,
    spread_min: 0.5, spread_max: 2, effective_range: 50, projectile_speed: 550, ammo_capacity: 30,
    damage_type: 'Physical', fire_modes: 'Auto',
  },
  slots: [
    { name: 'Barrel', resource_name: 'Iron', modifiers: [mod('weapon_damage', 'Damage', 1, 1.5)] },
    { name: 'Stock', resource_name: 'Tin', modifiers: [mod('weapon_recoil_kick', 'Recoil Kick', 1, 0.6)] },
  ],
}

describe('qualityDefaults', () => {
  it('starts every material at quality 500', () => {
    expect(qualityDefaults(RIFLE.slots)).toEqual({ 0: 500, 1: 500 })
    expect(qualityDefaults(undefined)).toEqual({})
  })
})

describe('simRows', () => {
  it('shows damage, DPS and recoil from base to crafted, with what changed in words', () => {
    expect(simRows(RIFLE, { 0: 500, 1: 500 })).toEqual([
      { key: 'weapon_damage', label: 'Damage', description: 'Damage dealt per hit', base: '10', crafted: '12.5', change: '25% more damage', tone: 'better' },
      { key: 'dps', label: 'DPS', description: 'Damage a second, from damage and fire rate', base: '100', crafted: '125', change: '25% more', tone: 'better' },
      { key: 'weapon_recoil_kick', label: 'Recoil kick', description: 'How much the weapon jumps when fired', base: '100%', crafted: '80%', change: '20% less recoil kick', tone: 'better' },
    ])
  })

  it('says no change at the base quality', () => {
    const rows = simRows(RIFLE, { 0: 0, 1: 0 })
    expect(rows.map((r) => [r.change, r.tone])).toEqual([['No change', 'same'], ['No change', 'same'], ['No change', 'same']])
  })

  it('marks a stat that gets worse', () => {
    const bp = { ...RIFLE, slots: [{ name: 'Barrel', resource_name: 'Iron', modifiers: [mod('weapon_firerate', 'Fire Rate', 0.9, 1.1)] }] }
    const [fire, dps] = simRows(bp, { 0: 0 })
    expect(fire).toMatchObject({ label: 'Fire rate', base: '600 a minute', crafted: '540 a minute', change: '10% slower', tone: 'worse' })
    expect(dps).toMatchObject({ crafted: '90', change: '10% less', tone: 'worse' })
  })

  it('leaves out what it cannot work out', () => {
    const bp = { slots: [{ name: 'Frame', resource_name: 'Iron', modifiers: [mod('weapon_damage', 'Damage', 1, 1.2)] }] }
    expect(simRows(bp, { 0: 1000 })).toEqual([
      { key: 'weapon_damage', label: 'Damage', description: 'Damage dealt per hit', base: '100%', crafted: '120%', change: '20% more damage', tone: 'better' },
    ])
    expect(simRows({ slots: [] }, {})).toEqual([])
  })
})

describe('fixedFacts', () => {
  it('lists the stats crafting does not change', () => {
    expect(fixedFacts(RIFLE.base_stats)).toEqual([
      { label: 'Spread', value: '0.5 to 2' },
      { label: 'Effective range', value: '50 m' },
      { label: 'Projectile speed', value: '550 m/s' },
      { label: 'Magazine', value: '30 rounds' },
      { label: 'Damage type', value: 'Physical' },
      { label: 'Fire modes', value: 'Auto' },
    ])
    expect(fixedFacts(null)).toEqual([])
    expect(fixedFacts({ effective_range: null })).toEqual([])
  })
})

describe('simulator choices', () => {
  const ARMOUR = { id: 2, name: 'ADP Core', type: 'armour', sub_type: 'combat', slots: [{ resource_name: 'Tin', modifiers: [mod('armor_damagemitigation', 'Mitigation', 1, 1.1)] }] }
  const SHIP = { id: 3, name: 'Greatsword Cannon', type: 'weapons', tag: 'BP_CRAFT_BEHR_cannon', slots: [{ resource_name: 'Iron', modifiers: [] }] }
  const SMG = { id: 4, name: 'Coda SMG', type: 'weapons', sub_type: 'smg', tag: 'BP_CRAFT_kast_smg', slots: [{ resource_name: 'Iron', modifiers: [mod('weapon_damage', 'Damage', 1, 1.1)] }] }
  const all = [RIFLE, ARMOUR, SHIP, SMG]

  it('can simulate only a blueprint whose materials change a stat', () => {
    expect(isSimulatable(RIFLE)).toBe(true)
    expect(isSimulatable(SHIP)).toBe(false)
    expect(isSimulatable({})).toBe(false)
  })

  it('counts what can be simulated in each category', () => {
    expect(simCounts(all)).toEqual({ fps_weapon: 2, fps_armour: 1, fps_ammo: 0, ship_weapon: 0, ship_component: 0 })
  })

  it('lists the blueprints in a category by name, each linking to its simulator', () => {
    expect(simChoices(all, 'fps_weapon', '')).toEqual([
      { key: '4', label: 'Coda SMG', detail: 'SMG, 1 material', to: '/crafting/sim?type=fps_weapon&bp=4' },
      { key: '1', label: 'P4-AR Rifle', detail: 'Rifle, 2 materials', to: '/crafting/sim?type=fps_weapon&bp=1' },
    ])
  })

  it('searches by name and kind', () => {
    expect(simChoices(all, 'fps_weapon', 'smg').map((r) => r.label)).toEqual(['Coda SMG'])
    expect(simChoices(all, 'fps_weapon', 'p4 rifle').map((r) => r.label)).toEqual(['P4-AR Rifle'])
  })
})

describe('my blueprints', () => {
  const items = [
    { id: 1, blueprint_uuid: 'a', item_name: 'Novia Bolt Magazine', blueprint_name: 'Novia Crossbow', type: 'ammo', is_owned: 1, is_wishlist: 0, builds: [] },
    { id: 2, blueprint_uuid: 'b', blueprint_name: 'P4-AR Rifle', type: 'weapons', sub_type: 'rifle', is_owned: 0, is_wishlist: 1, build_count: 2, builds: [{ id: 7 }, { id: 8 }] },
    { id: 3, blueprint_uuid: 'c', tag: 'BP_CRAFT_hdtc_jacket_01', is_owned: 0, is_wishlist: 0, has_quality_config: 1 },
  ]

  it('names a saved blueprint by its item, then the blueprint, then its tag', () => {
    expect(items.map(savedName)).toEqual(['Novia Bolt Magazine', 'P4-AR Rifle', 'Hdtc Jacket 01'])
  })

  it('describes a saved blueprint by its kind', () => {
    expect(savedSummary(items[1])).toBe('Weapon, rifle')
    expect(savedSummary(items[0])).toBe('Ammo')
    expect(savedSummary(items[2])).toBe(null)
  })

  it('counts owned, wishlist and saved builds', () => {
    expect(savedCounts(items)).toEqual({ all: 3, owned: 1, wishlist: 1, builds: 2, sim: 2 })
  })

  it('filters by what the player chose to show', () => {
    expect(filterSaved(items, 'owned').map((i) => i.id)).toEqual([1])
    expect(filterSaved(items, 'wishlist').map((i) => i.id)).toEqual([2])
    expect(filterSaved(items, 'sim').map((i) => i.id)).toEqual([2, 3])
    expect(filterSaved(items, 'all')).toHaveLength(3)
  })

  it('reads the filter from the address, falling back to all', () => {
    expect(readShow('owned')).toBe('owned')
    expect(readShow('nonsense')).toBe('all')
    expect(readShow(null)).toBe('all')
  })
})
