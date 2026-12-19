import { describe, it, expect } from 'vitest'
import {
  locationCrumbs, locationKind, shopLinks, missionLinks, placeLinks, lootPools, containerLoot, lootOnlyPlace, odds, shopPageStock,
} from './locationFacts'

describe('breadcrumb', () => {
  it('starts at Locations, walks down from the system and ends on the place', () => {
    const crumbs = locationCrumbs({
      name: 'Security Post Kareah',
      hierarchy: [
        { slug: 'starmapobject.stanton2a', name: 'Cellin' },
        { slug: 'starmapobject.stanton2', name: 'Crusader' },
        { slug: 'starmapobject.stantonstar', name: 'Stanton' },
      ],
    })
    expect(crumbs).toEqual([
      { label: 'Locations', to: '/poi' },
      { label: 'Stanton', to: '/poi/starmapobject.stantonstar' },
      { label: 'Crusader', to: '/poi/starmapobject.stanton2' },
      { label: 'Cellin', to: '/poi/starmapobject.stanton2a' },
      { label: 'Security Post Kareah' },
    ])
  })

  it('copes with a place that has no parents', () => {
    expect(locationCrumbs({ name: 'Stanton' })).toEqual([{ label: 'Locations', to: '/poi' }, { label: 'Stanton' }])
  })
})

describe('kind', () => {
  it('names a known kind in words and says nothing for an unknown one', () => {
    expect(locationKind('landing_zone')).toBe('Landing zone')
    expect(locationKind('unknown')).toBe(null)
    expect(locationKind(null)).toBe(null)
  })
})

describe('shops', () => {
  it('links each shop to its page with its kind, item count and price range', () => {
    const { rows } = shopLinks({
      count: 2,
      data: [
        { id: 1, slug: 'cousin-crows-orison', name: 'CousinCrows Orison', shop_type: 'clothing', item_count: 91, min_price: 4, max_price: 21200, has_uex_data: true },
        { id: 2, slug: null, name: 'Admin Office', shop_type: 'admin', item_count: 0, min_price: null, max_price: null, has_uex_data: false },
      ],
    })
    expect(rows).toEqual([
      { key: '1', label: 'Cousin Crows Orison', to: '/poi/shop/cousin-crows-orison', detail: 'Clothing shop, 91 items', value: '4–21,200 aUEC' },
      { key: '2', label: 'Admin Office', to: '/poi/shop/Admin%20Office', detail: 'Admin shop, no prices recorded yet', value: null },
    ])
  })

  it('passes on the note when the shops could not be read', () => {
    expect(shopLinks({ count: 0, partial: true, note: 'Shop enrichment unavailable', data: [] })).toEqual({ rows: [], failed: true })
  })
})

describe('missions', () => {
  const envelope = {
    count: 5,
    data: [
      { id: 1, title: '{DataHeistTitle_VH}', category: 'mercenary', reward_amount: 500000, is_dynamic_reward: 0, likely: false },
      { id: 2, title: 'get the goods', category: 'delivery', reward_amount: 12000, is_dynamic_reward: 0, likely: false },
      { id: 3, title: 'get the goods', category: 'delivery', reward_amount: 12000, is_dynamic_reward: 0, likely: false },
      { id: 4, title: 'Bounty Assignment: Group Warrant (ERT)', category: 'bounty_hunter', reward_amount: null, is_dynamic_reward: 1, likely: true },
      { id: 5, title: null, category: 'mercenary', reward_amount: 0, is_dynamic_reward: 0, likely: false },
    ],
  }

  it('links each named mission to the missions list searched for it, once', () => {
    const { rows } = missionLinks(envelope)
    expect(rows).toEqual([
      { key: '2', label: 'Get the goods', to: '/missions?q=get%20the%20goods', detail: 'Delivery', value: '12,000 aUEC' },
      { key: '4', label: 'Bounty Assignment: Group Warrant (ERT)', to: '/missions?q=Bounty%20Assignment%3A%20Group%20Warrant%20(ERT)', detail: 'Bounty hunter, placed here by its region', value: 'Pay varies' },
    ])
  })

  it('counts the missions that have no readable name instead of showing them', () => {
    expect(missionLinks(envelope).unnamed).toBe(2)
  })

  it('fills the placeholders it knows with plain words and still searches by the game title', () => {
    const titles = [
      '{ReputationRank} Rank - Direct {CargoGradeToken} Cargo Haul',
      '{ReputationRank} Rank - {CargoGradeToken} Cargo Haul',
      'Bounty Assignment: {TargetName} (HRT)',
      'Bounty Issued For {TargetName} (ERT)',
      'Escort {ShipName} safely',
    ]
    const { rows, unnamed } = missionLinks({
      count: titles.length,
      data: titles.map((title, id) => ({ id, title, category: 'hauling', reward_amount: 1000 + id, is_dynamic_reward: 0 })),
    })
    expect(rows.map((r) => r.label)).toEqual(['Direct cargo haul', 'Cargo haul', 'Bounty assignment (HRT)', 'Bounty issued (ERT)'])
    expect(rows[0].to).toBe(`/missions?q=${encodeURIComponent(titles[0])}&templates=1`)
    expect(unnamed).toBe(1)
  })

  it('names mission kinds in words', () => {
    const kinds = ['bountyhunter', 'hauling_planetary', 'missiontype.delivery', 'ecn', 'servicebeacon', 'salvage']
    const { rows } = missionLinks({ count: kinds.length, data: kinds.map((category, id) => ({ id, title: `Job ${id}`, category })) })
    expect(rows.map((r) => r.detail)).toEqual(['Bounty hunter', 'Planetary hauling', 'Delivery', 'ECN', 'Service beacon', 'Salvage'])
  })
})

describe('places', () => {
  it('links each place and says which have something recorded', () => {
    expect(placeLinks([
      { id: 9, slug: 'rr-cru-leo', name: 'Seraphim Station', has_activity: true },
      { id: 8, slug: 'visioncenter', name: 'Vision Center', has_activity: false },
    ])).toEqual([
      { key: '9', label: 'Seraphim Station', to: '/poi/rr-cru-leo', detail: 'Shops, missions or loot recorded' },
      { key: '8', label: 'Vision Center', to: '/poi/visioncenter', detail: null },
    ])
  })
})

describe('loot', () => {
  const envelope = {
    count: 2,
    data: [
      {
        loot_table: 'LootTable.Firepower', container_type: null, rolls: 3,
        items: [
          { uuid: 'g1', name: 'MK-4 Frag Grenade', category: 'weapon', rarity: 'Common', per_roll: 0.15, per_container_odds: 0.3859, render: { hash: 'h' } },
          { uuid: 'a1', name: 'Pembroke Helmet', category: 'helmet', rarity: 'Rare', per_roll: 0.004, per_container_odds: 0.012, render: null },
        ],
      },
      {
        loot_table: 'LootTable.Medical', container_type: 'Med crate', rolls: 1,
        items: [{ uuid: 'm1', name: 'MedPen', category: 'consumable', rarity: null, per_roll: 0.5, per_container_odds: 0.5 }],
      },
    ],
  }

  it('names each pool, says how often it rolls and links each item', () => {
    const { pools, total } = lootPools(envelope)
    expect(total).toBe(3)
    expect(pools.map((p) => [p.title, p.detail])).toEqual([
      ['Firepower', '3 rolls per container'],
      ['Med crate', '1 roll per container'],
    ])
    expect(pools[0].items[0]).toEqual({
      key: 'g1', name: 'MK-4 Frag Grenade', to: '/loot/g1/detail', render: { hash: 'h' }, quality: 'Common', perRoll: '15%', perContainer: '39%',
    })
  })

  it('filters by search, kind and quality, and offers only what is there', () => {
    const { kinds, qualities } = lootPools(envelope)
    expect(kinds.map((k) => k.value)).toEqual(['weapon', 'armour', 'consumable'])
    expect(qualities).toEqual(['Common', 'Rare'])
    expect(lootPools(envelope, { kind: 'armour' }).pools.map((p) => p.items.map((i) => i.key))).toEqual([['a1']])
    expect(lootPools(envelope, { quality: 'Common' }).shown).toBe(1)
    expect(lootPools(envelope, { q: 'medpen' }).pools.map((p) => p.title)).toEqual(['Med crate'])
  })

  it('writes small chances with more places', () => {
    expect(odds(0.5)).toBe('50%')
    expect(odds(0.036)).toBe('3.6%')
    expect(odds(0.004)).toBe('0.40%')
    expect(odds(null)).toBe(null)
    expect(odds(Number.NaN)).toBe(null)
  })
})

describe('loot of a place off the star map', () => {
  const items = [
    { uuid: 'p1', name: 'AdrenaPen (Demexatrine)', category: 'consumable', rarity: 'Common', perContainer: 0.0927, render: null },
    { uuid: 'k1', name: 'Arclight Pistol', category: 'weapon', rarity: 'Rare', perContainer: 0.004 },
    { uuid: 'k1', name: 'Arclight Pistol', category: 'weapon', rarity: 'Rare', perContainer: 0.004 },
  ]

  it('lists each item once with its chance per container, weapons first', () => {
    const { pools, total } = containerLoot(items)
    expect(total).toBe(2)
    expect(pools).toHaveLength(1)
    expect(pools[0].items.map((i) => [i.name, i.to, i.perRoll, i.perContainer])).toEqual([
      ['Arclight Pistol', '/loot/k1/detail', null, '0.40%'],
      ['AdrenaPen (Demexatrine)', '/loot/p1/detail', null, '9.3%'],
    ])
  })

  it('filters like the pools do', () => {
    expect(containerLoot(items, { quality: 'Common' }).shown).toBe(1)
    expect(containerLoot(items, { kind: 'weapon' }).pools[0].items.map((i) => i.key)).toEqual(['k1'])
  })

  it('names the place from its loot key', () => {
    expect(lootOnlyPlace('Cave_Daymar_Rich')).toEqual({ name: expect.stringMatching(/Daymar/), kind: expect.stringMatching(/Cave/) })
    expect(lootOnlyPlace('ColonialOutpost_Indy').name).toBeTruthy()
  })
})

describe('shop page stock', () => {
  it('links items that have an item page, rounds prices and filters by search and kind', () => {
    const items = [
      { uuid: 'r1', name: 'P4-AR Rifle', category: 'weapon', buyPrice: 1200.4, sellPrice: null, render: null },
      { uuid: 'x1', name: 'Odd Crate', category: 'unknown', buyPrice: 50, sellPrice: 0 },
    ]
    expect(shopPageStock(items)).toEqual({
      kinds: [{ value: 'weapon', label: 'Weapons' }, { value: 'unknown', label: 'Other' }],
      rows: [
        { key: 'x1-1', name: 'Odd Crate', buy: 50, sell: null, to: null, render: null },
        { key: 'r1-0', name: 'P4-AR Rifle', buy: 1200, sell: null, to: '/loot/r1/detail', render: null },
      ],
    })
    expect(shopPageStock(items, { q: 'rifle' }).rows.map((r) => r.name)).toEqual(['P4-AR Rifle'])
    expect(shopPageStock(items, { kind: 'weapon' }).rows.map((r) => r.name)).toEqual(['P4-AR Rifle'])
  })
})
