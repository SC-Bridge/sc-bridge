import { describe, it, expect, vi } from 'vitest'
import { featuredShip, salvageableTarget, shipNumbers, shipImage, hasActiveFilters } from './shipDatabase'

const ship = (slug, over = {}) => ({
  slug, name: slug, production_status: 'flight_ready', render: { hash: `h-${slug}` }, ...over,
})

describe('featuredShip', () => {
  const ships = ['c', 'a', 'b', 'd'].map((s) => ship(s))
  const day = (n) => new Date(Date.UTC(2026, 11, 1 + n, 12))

  it('picks the same ship all day, for everyone', () => {
    const morning = new Date(Date.UTC(2026, 11, 17, 0, 5))
    const night = new Date(Date.UTC(2026, 11, 17, 23, 55))
    expect(featuredShip(ships, morning).slug).toBe(featuredShip([...ships].reverse(), night).slug)
  })

  it('moves to the next ship each day and comes round again', () => {
    const picks = [0, 1, 2, 3].map((n) => featuredShip(ships, day(n)).slug)
    expect(new Set(picks).size).toBe(4)
    expect(featuredShip(ships, day(4)).slug).toBe(picks[0])
  })

  it('only features flight-ready ships that have a render', () => {
    const pool = [ship('concept', { production_status: 'in_concept' }), ship('bare', { render: null }), ship('ok')]
    for (let n = 0; n < 5; n++) expect(featuredShip(pool, day(n)).slug).toBe('ok')
  })

  it('features nothing when no ship qualifies', () => {
    expect(featuredShip([ship('bare', { render: null })], day(0))).toBeNull()
    expect(featuredShip(null, day(0))).toBeNull()
  })
})

describe('salvageableTarget', () => {
  it('lands on the Ship Database with the salvageable filter set', () => {
    expect(salvageableTarget('')).toBe('/ships?salvageable=1')
  })

  it('keeps the old page search and salvage type', () => {
    expect(salvageableTarget('?q=cutlass&variant=derelict')).toBe('/ships?q=cutlass&variant=derelict&salvageable=1')
  })
})

describe('shipNumbers', () => {
  it('gives size, crew, cargo and pledge price', () => {
    const n = shipNumbers({ size_label: 'Large', crew_min: 4, crew_max: 6, cargo: 456, pledge_price: 600 })
    expect(n).toEqual([
      { label: 'Size', value: 'Large' },
      { label: 'Crew', value: '4–6' },
      { label: 'Cargo', value: '456', unit: 'SCU' },
      { label: 'Pledge', value: '$600' },
    ])
  })

  it('leaves out what a ship does not have, without logging', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(shipNumbers({ size_label: 'Small', crew_min: 1, crew_max: 1, cargo: 0 })).toEqual([
      { label: 'Size', value: 'Small' },
      { label: 'Crew', value: '1' },
    ])
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('puts sizes in sentence case (the data has "small", "snub")', () => {
    expect(shipNumbers({ size_label: 'snub' })[0]).toEqual({ label: 'Size', value: 'Snub' })
  })

  it('shows the in-game price when there is no pledge price', () => {
    expect(shipNumbers({ price_auec: 1250000 }).at(-1)).toEqual({ label: 'In game', value: '1,250,000', unit: 'aUEC' })
  })
})

describe('shipImage', () => {
  it('prefers the render, then an absolute RSI image, then the base hull image', () => {
    expect(shipImage({ render: { hash: 'x' }, image_url_small: 'https://rsi/a.jpg' }, null)).toBe('https://renders.scbridge.app/x/512.webp')
    expect(shipImage({ image_url_small: '/media/a.jpg', image_url_medium: 'https://rsi/m.jpg' }, null)).toBe('https://rsi/m.jpg')
    expect(shipImage({ image_url_small: '/media/a.jpg' }, 'https://rsi/base.jpg')).toBe('https://rsi/base.jpg')
    expect(shipImage({}, null)).toBeNull()
  })
})

describe('hasActiveFilters', () => {
  it('counts search and every filter, but not sort, view or page', () => {
    expect(hasActiveFilters(new URLSearchParams('sort=price&dir=desc&view=rows&page=2&mfr=all'))).toBe(false)
    expect(hasActiveFilters(new URLSearchParams('q=x'))).toBe(true)
    expect(hasActiveFilters(new URLSearchParams('salvageable=1'))).toBe(true)
    expect(hasActiveFilters(new URLSearchParams('size=Large'))).toBe(true)
  })
})
