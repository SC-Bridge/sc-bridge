// What /trade shows (UX overhaul plan 34). Pure rules.
import { describe, it, expect, vi } from 'vitest'
import {
  commodityRows, filterTrade, tradeFilterOptions, categoryLabel, priceText, listItem, priceTableRows, commodityLink,
} from './tradeList'

const listing = (o) => ({ item_uuid: 'u', buy_price: null, sell_price: null, base_inventory: null, max_inventory: null, shop_name: 'Admin', shop_slug: 'admin', shop_display_name: 'Admin Levski', location_label: 'Levski', ...o })
const DATA = {
  commodities: [
    { id: 1, slug: 'agricium', name: 'Agricium', category: 'metals', type_name: 'Metal', is_raw: 0, scu_per_unit: 0.01, listings: [
      listing({ buy_price: 25.34, base_inventory: 1000.4, max_inventory: 2000 }),
      listing({ shop_display_name: 'Admin Grim HEX', location_label: 'Grim HEX', buy_price: 24.9, sell_price: 25.45 }),
      listing({ shop_display_name: 'Admin Rest Stop', location_label: 'Rest Stops', sell_price: 26.1 }),
      listing({ shop_display_name: 'Nothing', location_label: 'Lorville' }),
    ] },
    { id: 2, slug: 'agriculturalsupplies', name: 'Agricultural Supplies', category: 'agriculturalsupplies', type_name: 'Agricultural Supply', is_raw: 0, listings: [
      listing({ buy_price: 1.11749 }),
    ] },
    { id: 3, slug: 'quantainium', name: 'Quantainium', category: 'minerals', subtype_name: 'Raw', is_raw: 1, listings: [] },
    { id: 4, slug: 'waste', name: 'Waste', category: 'waste', listings: null },
  ],
  locations: ['Grim HEX', 'Levski', 'Rest Stops'],
}

describe('priceText', () => {
  it('shows a price to two places in aUEC', () => {
    expect(priceText(25.34)).toBe('25.34 aUEC')
    expect(priceText(1.11749)).toBe('1.12 aUEC')
    expect(priceText(1234.5)).toBe('1,234.50 aUEC')
  })
  it('has no text for no price', () => {
    expect(priceText(0)).toBeNull()
    expect(priceText(null)).toBeNull()
    expect(priceText(Number.NaN)).toBeNull()
  })
})

describe('categoryLabel', () => {
  it('names categories in words', () => {
    expect(categoryLabel('agriculturalsupplies')).toBe('Agricultural supplies')
    expect(categoryLabel('non_metals')).toBe('Non-metals')
    expect(categoryLabel('metals')).toBe('Metals')
    expect(categoryLabel('halogens')).toBe('Halogens')
    expect(categoryLabel(null)).toBe('Commodity')
  })
})

describe('commodityRows', () => {
  const rows = commodityRows(DATA)
  const agricium = rows.find((r) => r.slug === 'agricium')

  it('keeps only listings with a price, cheapest buy first', () => {
    expect(agricium.listings.map((l) => l.place)).toEqual(['Grim HEX', 'Levski', 'Rest Stops'])
  })

  it('finds the best buy (lowest) and best sell (highest), and where', () => {
    expect(agricium.bestBuy).toEqual({ price: 24.9, place: 'Grim HEX' })
    expect(agricium.bestSell).toEqual({ price: 26.1, place: 'Rest Stops' })
  })

  it('links a place with a page and leaves one without plain', () => {
    expect(agricium.listings[0].placeTo).toBe('/poi/grim-hex')
    expect(agricium.listings.find((l) => l.place === 'Rest Stops').placeTo).toBeNull()
  })

  it('has no best price when nothing is listed', () => {
    const q = rows.find((r) => r.slug === 'quantainium')
    expect(q.priced).toBe(false)
    expect(q.bestBuy).toBeNull()
    expect(q.bestSell).toBeNull()
    expect(rows.find((r) => r.slug === 'waste').listings).toEqual([])
  })

  it('leaves out a type that only repeats the category', () => {
    expect(rows.find((r) => r.slug === 'agriculturalsupplies').type).toBeNull()
    expect(agricium.type).toBeNull()
    const [gold] = commodityRows({ commodities: [{ slug: 'g', name: 'Gold', category: 'metals', type_name: 'Precious metal', listings: [] }] })
    expect(gold.type).toBe('Precious metal')
  })

  it('sorts commodities by name', () => {
    expect(rows.map((r) => r.name)).toEqual(['Agricium', 'Agricultural Supplies', 'Quantainium', 'Waste'])
  })

  it('leaves out a commodity with no name, and says so', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const out = commodityRows({ commodities: [{ id: 9, slug: 'x', name: '', listings: [] }] })
    expect(out).toEqual([])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})

describe('filterTrade', () => {
  const rows = commodityRows(DATA)
  const names = (f) => filterTrade(rows, { q: '', cat: 'all', loc: 'all', trade: 'all', unpriced: '', ...f }).map((r) => r.name)

  it('shows only commodities with a price unless asked', () => {
    expect(names({})).toEqual(['Agricium', 'Agricultural Supplies'])
    expect(names({ unpriced: '1' })).toHaveLength(4)
  })

  it('filters by category, place and what can be bought or sold', () => {
    expect(names({ cat: 'metals' })).toEqual(['Agricium'])
    expect(names({ loc: 'Rest Stops' })).toEqual(['Agricium'])
    expect(names({ trade: 'sell' })).toEqual(['Agricium'])
    expect(names({ trade: 'buy' })).toEqual(['Agricium', 'Agricultural Supplies'])
  })

  it('searches the name, category and type', () => {
    expect(names({ q: 'supply' })).toEqual(['Agricultural Supplies'])
    expect(names({ q: 'metal' })).toEqual(['Agricium'])
    expect(names({ q: 'raw', unpriced: '1' })).toEqual(['Quantainium'])
  })
})

describe('tradeFilterOptions', () => {
  it('offers the categories and places in the data', () => {
    const { categories, places } = tradeFilterOptions(commodityRows(DATA), DATA.locations)
    expect(categories[0]).toEqual({ value: 'all', label: 'Any category' })
    expect(categories.map((c) => c.label)).toEqual(['Any category', 'Agricultural supplies', 'Metals', 'Minerals', 'Waste'])
    expect(places.map((p) => p.value)).toEqual(['all', 'Grim HEX', 'Levski', 'Rest Stops'])
  })
})

describe('listItem', () => {
  it('is a row with the best buy and best sell', () => {
    const row = commodityRows(DATA).find((r) => r.slug === 'agricium')
    expect(listItem(row, '/trade?commodity=agricium')).toEqual({
      key: 'agricium', label: 'Agricium', to: '/trade?commodity=agricium', detail: 'Metals',
      values: [{ label: 'Buy', value: '24.90 aUEC' }, { label: 'Sell', value: '26.10 aUEC' }],
    })
  })
  it('says when there is no price', () => {
    const row = commodityRows(DATA).find((r) => r.slug === 'agriculturalsupplies')
    expect(listItem(row, '/x').values[1]).toEqual({ label: 'Sell', value: 'No price' })
  })
})

describe('commodityLink', () => {
  it('opens a commodity, keeping the filters', () => {
    expect(commodityLink(new URLSearchParams('cat=metals'), 'agricium')).toBe('/trade?cat=metals&commodity=agricium')
  })
  it('closes it', () => {
    expect(commodityLink(new URLSearchParams('cat=metals&commodity=agricium'), null)).toBe('/trade?cat=metals')
    expect(commodityLink(new URLSearchParams('commodity=agricium'), null)).toBe('/trade')
  })
})

describe('priceTableRows', () => {
  it('has a row per place with prices and stock in words', () => {
    const row = commodityRows(DATA).find((r) => r.slug === 'agricium')
    const levski = priceTableRows(row).find((r) => r.placeName === 'Levski')
    expect(levski).toMatchObject({ shop: 'Admin Levski', buy: '25.34 aUEC', sell: null, stock: '1,000', max: '2,000' })
  })
})
