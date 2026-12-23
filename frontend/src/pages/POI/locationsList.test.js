import { describe, it, expect } from 'vitest'
import {
  locationSystem, bestRarity, lootLocations, filterLocations, locationPlace, findsNote,
  lootFactions, shopRows, filterShops, shopTypeLabel, shopStock,
} from './locationsList'

describe('systems', () => {
  it('names a system only when the key says which', () => {
    expect(locationSystem('caves/Loot_Caves_Occupied_Sand_Pyro')).toBe('pyro')
    expect(locationSystem('caves/Loot_Caves_Occupied_Rock_Stanton')).toBe('stanton')
    expect(locationSystem('Cave_Daymar_Rich')).toBe('stanton')
    expect(locationSystem('WelcomeToNyx')).toBe('nyx')
    expect(locationSystem('contestedzones/ContestedZone_1a')).toBe('pyro')
    expect(locationSystem('ColonialOutpost_Indy')).toBe(null)
    expect(locationSystem('Station_Rund_Hangar')).toBe(null)
  })
})

describe('loot locations', () => {
  const CONTAINERS = [
    { key: 'ColonialOutpost_Indy', itemCount: 120, rarities: { Common: 4, Rare: 1 } },
    { key: 'Cave_Daymar_Rich', itemCount: 1500, rarities: { Common: 9, Legendary: 2 } },
    { key: 'caves/Loot_Caves_Occupied_Sand_Pyro', itemCount: 40, rarities: {} },
    { key: 'DistributionCentre_MultiConfig_Lobby_High', itemCount: 3 },
    { key: 'Kareah', itemCount: 9, rarities: { Uncommon: 1 } },
  ]
  const entries = lootLocations(CONTAINERS)

  it('leaves out templates and reads each key', () => {
    expect(entries.map((e) => e.key)).not.toContain('DistributionCentre_MultiConfig_Lobby_High')
    const cave = entries.find((e) => e.key === 'Cave_Daymar_Rich')
    expect(cave).toMatchObject({ name: 'Daymar — Cave (Rich)', type: 'cave', system: 'stanton', items: 1500, best: 'Legendary', to: '/poi/Cave_Daymar_Rich' })
    expect(entries.find((e) => e.key === 'caves/Loot_Caves_Occupied_Sand_Pyro').to).toBe('/poi/caves%2FLoot_Caves_Occupied_Sand_Pyro')
  })

  it('orders by type then name, and filters by type, system and text', () => {
    expect(filterLocations(entries).map((e) => e.key)).toEqual([
      'Kareah', 'Cave_Daymar_Rich', 'caves/Loot_Caves_Occupied_Sand_Pyro', 'ColonialOutpost_Indy',
    ])
    expect(filterLocations(entries, { type: 'cave' }).map((e) => e.key)).toEqual(['Cave_Daymar_Rich', 'caves/Loot_Caves_Occupied_Sand_Pyro'])
    // Locations in any system stay listed when a system is chosen.
    expect(filterLocations(entries, { system: 'pyro' }).map((e) => e.key)).toEqual([
      'Kareah', 'caves/Loot_Caves_Occupied_Sand_Pyro', 'ColonialOutpost_Indy',
    ])
    expect(filterLocations(entries, { q: 'daymar' }).map((e) => e.key)).toEqual(['Cave_Daymar_Rich'])
  })

  it('says where a location is and what it finds', () => {
    const cave = entries.find((e) => e.key === 'Cave_Daymar_Rich')
    const outpost = entries.find((e) => e.key === 'ColonialOutpost_Indy')
    expect(locationPlace(cave)).toBe('Cave in Stanton')
    expect(locationPlace(outpost)).toBe('Outpost, any system')
    expect(findsNote(cave.best)).toBe('Finds up to legendary')
    expect(findsNote(bestRarity({}))).toBe(null)
  })
})

describe('factions', () => {
  it('names, sorts and filters the factions that drop loot', () => {
    const rows = lootFactions([
      { key: 'ninetails', name: 'Nine Tails', itemCount: 12, rarities: { Epic: 1 } },
      { key: 'advocacy', itemCount: 3, rarities: {} },
    ])
    expect(rows.map((r) => [r.name, r.to, r.best])).toEqual([
      ['Advocacy', '/npc-loadouts?faction=advocacy', null],
      ['Nine Tails', '/npc-loadouts?faction=ninetails', 'Epic'],
    ])
    expect(lootFactions([{ key: 'ninetails', name: 'Nine Tails' }, { key: 'advocacy', name: 'Advocacy' }], 'nine').map((r) => r.key)).toEqual(['ninetails'])
  })
})

describe('shops', () => {
  const SHOPS = [
    { id: 1, slug: 'cm-lorville', display_name: 'Cubby Blast', shop_type: 'weapons', item_count: 40, location_name: 'Lorville' },
    { id: 2, slug: 'ruin', display_name: 'Ruin Station Shop', shop_type: 'fps', item_count: 10, location_name: 'Ruin Station' },
    { id: 3, slug: 'empty', display_name: 'Empty Kiosk', shop_type: 'general', item_count: 0, location_name: 'Lorville' },
    { id: 4, slug: 'gone', display_name: 'Old Shop', shop_type: 'general', item_count: 5, location_name: 'Port Olisar (Removed)' },
    { id: 5, slug: 'nowhere', display_name: 'Lost Shop', shop_type: 'item', item_count: 2, location_name: 'Somewhere Odd' },
  ]
  const rows = shopRows(SHOPS)

  it('places each stocked shop in its system, without removed or empty shops', () => {
    expect(rows.map((r) => r.slug).sort()).toEqual(['cm-lorville', 'nowhere', 'ruin'])
    expect(rows.find((r) => r.slug === 'cm-lorville')).toMatchObject({ system: 'stanton', place: 'Stanton, Hurston, Lorville', items: 40 })
    expect(rows.find((r) => r.slug === 'ruin').system).toBe('pyro')
    expect(rows.find((r) => r.slug === 'nowhere')).toMatchObject({ system: null, place: 'Somewhere Odd' })
  })

  // UX overhaul plan 33: a shop in a group of places ("Pyro Settlements",
  // "Gateways") is named by its own place, not the group's.
  it('names the place, not the group it is filed under', () => {
    const grouped = shopRows([
      { id: 6, slug: 'bullock', display_name: 'Store', shop_type: 'general', item_count: 3, location_name: "Bullock's Reach" },
      { id: 7, slug: 'gate', display_name: 'Gate Shop', shop_type: 'general', item_count: 3, location_name: 'Pyro Gateway (Stanton)' },
      { id: 8, slug: 'hickes', display_name: 'Outpost Shop', shop_type: 'general', item_count: 3, location_name: 'Hickes Research' },
    ])
    expect(grouped.find((r) => r.slug === 'bullock').place).toBe("Pyro, Bullock's Reach")
    expect(grouped.find((r) => r.slug === 'gate').place).toBe('Stanton, Pyro Gateway (Stanton)')
    expect(grouped.find((r) => r.slug === 'hickes').place).toBe('Stanton, Hurston, Hickes Research')
  })

  it('lists shops by place, with no place listed last', () => {
    const order = filterShops(shopRows([
      { id: 9, slug: 'none', display_name: 'A Kiosk', shop_type: 'general', item_count: 1, location_name: null },
      ...SHOPS,
    ])).map((r) => r.slug)
    expect(order.at(-1)).toBe('none')
  })

  it('filters by system, shop type and text', () => {
    expect(filterShops(rows, { system: 'stanton' }).map((r) => r.slug)).toEqual(['cm-lorville'])
    expect(filterShops(rows, { shopType: 'fps' }).map((r) => r.slug)).toEqual(['ruin'])
    expect(filterShops(rows, { q: 'lorville' }).map((r) => r.slug)).toEqual(['cm-lorville'])
  })

  it('names shop types in words', () => {
    expect(shopTypeLabel('fps')).toBe('Personal gear')
    expect(shopTypeLabel('armor')).toBe('Armour')
    expect(shopTypeLabel('space_food')).toBe('Space food')
  })

  it('lists a shop\'s stock by name, with prices it has and item pages for loot items', () => {
    const stock = shopStock([
      { item_uuid: 'b', resolved_name: 'Rifle', buy_price: 1200.4, sell_price: null, loot_uuid: 'b' },
      { item_uuid: 'a', resolved_name: 'Aurora MR', buy_price: 0, sell_price: 300, loot_uuid: null },
    ])
    expect(stock.map((s) => [s.name, s.buy, s.sell, s.to])).toEqual([
      ['Aurora MR', null, 300, null],
      ['Rifle', 1200, null, '/loot/b/detail'],
    ])
  })
})
