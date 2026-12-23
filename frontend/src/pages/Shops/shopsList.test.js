// What /shops shows (UX overhaul plan 33). Pure rules.
import { describe, it, expect } from 'vitest'
import {
  placeLink, shopList, filterShopList, shopFilterOptions, chosenType, itemSearchLink, shopListItem,
} from './shopsList'

const SHOPS = [
  { id: 1, slug: 'tammany-lorville', display_name: 'Tammany and Sons', shop_type: 'clothing', item_count: 40, location_name: 'Lorville' },
  { id: 2, slug: 'casaba-area18', display_name: 'Casaba Outlet', shop_type: 'clothing', item_count: 30, location_name: 'Area18' },
  { id: 3, slug: 'empty', display_name: 'Empty Kiosk', shop_type: 'general', item_count: 0, location_name: 'Lorville' },
  { id: 4, slug: 'gate', display_name: 'Gateway Supplies', shop_type: 'general', item_count: 12, location_name: 'Pyro Gateway (Stanton)' },
  { id: 5, slug: 'olisar', display_name: 'Olisar Kiosk', shop_type: 'weapons', item_count: 5, location_name: 'Port Olisar' },
  { id: 6, slug: 'drifter', display_name: 'Drifter', shop_type: 'ships', item_count: 3, location_name: null },
  { id: 7, slug: 'bullock', display_name: "Bullock's Store", shop_type: 'general', item_count: 9, location_name: "Bullock's Reach" },
]

describe('placeLink', () => {
  it('links a place by its name', () => {
    expect(placeLink('Lorville')).toBe('/poi/lorville')
    expect(placeLink("Bullock's Reach")).toBe('/poi/bullock-s-reach')
    expect(placeLink('ARC-L1 Wide Forest Station')).toBe('/poi/arc-l1-wide-forest-station')
  })

  it('uses the star map page where the shop names the place differently', () => {
    expect(placeLink('Pyro Gateway (Stanton)')).toBe('/poi/rr-jp-stantonpyro')
    expect(placeLink('Stanton Gateway (Nyx)')).toBe('/poi/rr-jp-nyxcastra')
    expect(placeLink('Checkmate Station')).toBe('/poi/rr-p2-l4')
    expect(placeLink('Green Imperial Housing Exchange')).toBe('/poi/lorville')
  })

  it('leaves places without a page unlinked', () => {
    expect(placeLink('Port Olisar')).toBeNull()
    expect(placeLink('Outposts')).toBeNull()
    expect(placeLink('Rest Stops')).toBeNull()
    expect(placeLink(null)).toBeNull()
    expect(placeLink('')).toBeNull()
  })
})

describe('shopList', () => {
  it('keeps only shops that stock something, each with its page and place', () => {
    const rows = shopList(SHOPS)
    expect(rows.map((r) => r.slug)).not.toContain('empty')
    expect(rows).toHaveLength(6)
    const tammany = rows.find((r) => r.slug === 'tammany-lorville')
    expect(tammany.to).toBe('/poi/shop/tammany-lorville')
    expect(tammany.place).toBe('Stanton, Hurston, Lorville')
    expect(tammany.placeTo).toBe('/poi/lorville')
    expect(tammany.location).toBe('Lorville')
    const drifter = rows.find((r) => r.slug === 'drifter')
    expect(drifter.place).toBeNull()
    expect(drifter.placeTo).toBeNull()
  })

  it('encodes a slug in the shop link', () => {
    const [row] = shopList([{ id: 9, slug: 'a b', display_name: 'A', shop_type: 'general', item_count: 1, location_name: 'Lorville' }])
    expect(row.to).toBe('/poi/shop/a%20b')
  })
})

describe('chosenType', () => {
  const rows = shopList(SHOPS)
  it('keeps a type some shop has, in any case', () => {
    expect(chosenType('clothing', rows)).toBe('clothing')
    expect(chosenType('SHIPS', rows)).toBe('ships')
  })
  it('treats a type no shop has as any type', () => {
    expect(chosenType('admin', rows)).toBe('all')
    expect(chosenType('event', rows)).toBe('all')
    expect(chosenType('all', rows)).toBe('all')
  })
})

describe('filterShopList', () => {
  const rows = shopList(SHOPS)
  const names = (f) => filterShopList(rows, { q: '', type: 'all', system: 'all', loc: 'all', ...f }).map((r) => r.name)

  it('filters by type, system and place', () => {
    expect(names({ type: 'clothing' }).sort()).toEqual(['Casaba Outlet', 'Tammany and Sons'])
    expect(names({ loc: 'Lorville' })).toEqual(['Tammany and Sons'])
    expect(names({ loc: 'unlocated' })).toEqual(['Drifter'])
    expect(names({ system: 'pyro' })).toEqual(["Bullock's Store"])
  })

  it('searches shop names and places', () => {
    expect(names({ q: 'casaba' })).toEqual(['Casaba Outlet'])
    expect(names({ q: 'hurston' })).toEqual(['Tammany and Sons'])
  })

  it('ignores an old type no shop has', () => {
    expect(names({ type: 'event' })).toHaveLength(6)
  })
})

describe('shopFilterOptions', () => {
  it('offers the types and places the shops have, by name', () => {
    const { types, places } = shopFilterOptions(shopList(SHOPS))
    expect(types[0]).toEqual({ value: 'all', label: 'Any type' })
    expect(types.map((t) => t.label)).toContain('Clothing')
    expect(types.map((t) => t.value)).not.toContain('admin')
    expect(places[0]).toEqual({ value: 'all', label: 'Any place' })
    expect(places.map((p) => p.value)).toEqual(['all', 'Area18', "Bullock's Reach", 'Lorville', 'Port Olisar', 'Pyro Gateway (Stanton)', 'unlocated'])
    expect(places.at(-1)).toEqual({ value: 'unlocated', label: 'Place not listed' })
  })
})

describe('shopListItem', () => {
  it('is a link row: shop, type, place and stock', () => {
    const row = shopList(SHOPS).find((r) => r.slug === 'tammany-lorville')
    expect(shopListItem(row)).toEqual({
      key: '1', label: 'Tammany and Sons', to: '/poi/shop/tammany-lorville', detail: 'Clothing',
      place: { label: 'Stanton, Hurston, Lorville', to: '/poi/lorville' }, value: '40 items',
    })
  })
  it('says when no place is listed', () => {
    const row = shopList(SHOPS).find((r) => r.slug === 'drifter')
    expect(shopListItem(row).place).toEqual({ label: 'Place not listed', to: null })
    expect(shopListItem(row).value).toBe('3 items')
  })
})

describe('itemSearchLink', () => {
  it('opens the Item Finder on the search', () => {
    expect(itemSearchLink(' Karna rifle ')).toBe('/loot?q=Karna+rifle')
    expect(itemSearchLink('')).toBe('/loot')
  })
})
