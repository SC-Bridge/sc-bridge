// /poi/:slug, /poi/:type/:slug and /poi/at/:parentSlug on the Showroom kit
// (UX overhaul plan 30). These replace LocationRenders.test.jsx and
// POILootPool.test.jsx, which tested the old loot table and its render pop-up.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

const KAREAH = {
  location: {
    slug: 'Kareah', canonical_slug: 'Kareah', name: 'Security Post Kareah', type: 'unknown',
    description: 'A security post above Cellin.',
    hierarchy: [
      { slug: 'starmapobject.stanton2a', name: 'Cellin' },
      { slug: 'starmapobject.stanton2', name: 'Crusader' },
      { slug: 'starmapobject.stantonstar', name: 'Stanton' },
    ],
  },
  shops: { count: 1, partial: false, data: [{ id: 7, slug: 'kareah-armory', name: 'Kareah Armory', shop_type: 'weapons', item_count: 12, min_price: 100, max_price: 900, has_uex_data: true }] },
  loot_pools: {
    count: 1, partial: false,
    data: [{
      loot_table: 'LootTable.Firepower', container_type: null, rolls: 3,
      items: [
        { uuid: 'g1', name: 'MK-4 Frag Grenade', category: 'weapon', rarity: 'Common', per_roll: 0.15, per_container_odds: 0.39, render: null },
        { uuid: 'h1', name: 'Pembroke Helmet', category: 'helmet', rarity: 'Rare', per_roll: 0.004, per_container_odds: 0.012, render: null },
      ],
    }],
  },
  missions: {
    count: 2, partial: false,
    data: [
      { id: 1, title: 'Clear the post', category: 'mercenary', reward_amount: 40000, is_dynamic_reward: 0, likely: false },
      { id: 2, title: '{RawTitle_VH}', category: 'mercenary', reward_amount: 1, is_dynamic_reward: 0, likely: false },
    ],
  },
  npc_factions: { count: 0, partial: true, note: 'NPC spawn data not yet indexed by POI', data: [] },
  siblings: { count: 1, partial: false, truncated: true, data: [{ id: 5, slug: 'stanton2a-emshelter', name: 'Ashburn Channel Aid Shelter', has_activity: false }] },
}
const CHILDREN = {
  parent: { slug: 'Kareah', name: 'Security Post Kareah' },
  children: [
    { id: 11, slug: 'kareah-hangar', name: 'Kareah Hangar', has_activity: true },
    { id: 12, slug: 'kareah-roof', name: 'Kareah Roof', has_activity: false },
  ],
}
const SHOPS = [{ id: 7, slug: 'kareah-armory', display_name: 'Kareah Armory', shop_type: 'weapons', item_count: 12, location_name: 'Security Post Kareah' }]
const SHOP_ITEMS = {
  items: [
    { uuid: 'r1', name: 'P4-AR Rifle', category: 'weapon', buyPrice: 1200, render: null },
    { uuid: 'x1', name: 'Odd Crate', category: 'unknown', buyPrice: 50 },
  ],
}

const CAVE_ITEMS = {
  items: [
    { uuid: 'p1', name: 'AdrenaPen (Demexatrine)', category: 'consumable', rarity: 'Common', perContainer: 0.0927, render: null },
    { uuid: 'k1', name: 'Arclight Pistol', category: 'weapon', rarity: 'Rare', perContainer: 0.004, render: null },
  ],
}

const state = {}
const refetch = { poi: vi.fn(), children: vi.fn(), shop: vi.fn(), container: vi.fn() }
const empty = { data: null, loading: false, error: null }

vi.mock('../../hooks/useAPI', () => ({
  usePOI: (slug) => ({ ...empty, refetch: refetch.poi, ...(state.poi?.(slug) ?? {}) }),
  usePOIChildren: (slug) => ({ ...empty, refetch: refetch.children, ...(state.children?.(slug) ?? {}) }),
  useLootLocationDetail: (type) => (type === 'shop'
    ? { ...empty, refetch: refetch.shop, ...state.shop }
    : { ...empty, refetch: refetch.container, ...state.container }),
  useAPI: (path) => (path === '/gamedata/shops' ? { ...empty, refetch: vi.fn(), ...state.shops } : { ...empty, refetch: vi.fn() }),
}))

import LocationDetail from './LocationDetail'
import LocationChildren from './LocationChildren'

function Where() {
  const loc = useLocation()
  return <p data-testid="where">{loc.pathname}{loc.search}</p>
}

function setup(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/poi/at/:parentSlug" element={<LocationChildren />} />
        <Route path="/poi/:slug" element={<LocationDetail />} />
        <Route path="/poi/:type/:slug" element={<LocationDetail />} />
        <Route path="*" element={null} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('where').textContent

beforeEach(() => {
  for (const k of Object.keys(state)) delete state[k]
  for (const f of Object.values(refetch)) f.mockClear()
  state.poi = () => ({ data: KAREAH })
  state.children = () => ({ data: CHILDREN })
  state.shops = { data: SHOPS }
  state.shop = { data: SHOP_ITEMS }
  state.container = { data: CAVE_ITEMS }
})

describe('a location', () => {
  it('names the place, shows its parents as a breadcrumb and says what is there', () => {
    setup('/poi/Kareah')
    expect(screen.getByRole('heading', { level: 1, name: 'Security Post Kareah' })).toBeInTheDocument()
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Locations' })).toHaveAttribute('href', '/poi')
    expect(within(crumbs).getByRole('link', { name: 'Stanton' })).toHaveAttribute('href', '/poi/starmapobject.stantonstar')
    expect(within(crumbs).getByRole('link', { name: 'Cellin' })).toHaveAttribute('href', '/poi/starmapobject.stanton2a')
    expect(screen.getByText('A security post above Cellin.')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/undefined|NaN/)
  })

  it('links its shops, missions, loot, places inside it and places nearby', () => {
    setup('/poi/Kareah')
    expect(within(screen.getByRole('list', { name: 'Shops here' })).getByRole('link', { name: /Kareah Armory/ })).toHaveAttribute('href', '/poi/shop/kareah-armory')
    expect(within(screen.getByRole('list', { name: 'Missions here' })).getByRole('link', { name: /Clear the post/ })).toHaveAttribute('href', '/missions?q=Clear%20the%20post')
    expect(within(screen.getByRole('list', { name: 'Firepower' })).getByRole('link', { name: /Pembroke Helmet/ })).toHaveAttribute('href', '/loot/h1/detail')
    expect(within(screen.getByRole('list', { name: 'Places inside Security Post Kareah' })).getByRole('link', { name: /Kareah Hangar/ })).toHaveAttribute('href', '/poi/kareah-hangar')
    expect(within(screen.getByRole('list', { name: 'Nearby' })).getByRole('link', { name: /Ashburn Channel/ })).toHaveAttribute('href', '/poi/stanton2a-emshelter')
    expect(screen.getByRole('link', { name: 'See every place in Cellin' })).toHaveAttribute('href', '/poi/at/starmapobject.stanton2a')
  })

  it('leaves out missions with no readable name and says how many', () => {
    setup('/poi/Kareah')
    expect(screen.queryByText(/RawTitle/)).not.toBeInTheDocument()
    expect(screen.getByText('1 more mission has no readable name yet.')).toBeInTheDocument()
  })

  it('keeps the loot filters in the address', () => {
    setup('/poi/Kareah')
    fireEvent.change(screen.getByLabelText('Quality'), { target: { value: 'Rare' } })
    expect(where()).toBe('/poi/Kareah?quality=Rare')
    expect(screen.queryByRole('link', { name: /MK-4 Frag Grenade/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Pembroke Helmet/ })).toBeInTheDocument()
  })

  it('opens with the loot filters from the address', () => {
    setup('/poi/Kareah?kind=weapon')
    expect(screen.getByLabelText('Kind')).toHaveValue('weapon')
    expect(screen.queryByRole('link', { name: /Pembroke Helmet/ })).not.toBeInTheDocument()
  })

  it('keeps an alias address, so the loot keyed by it stays', () => {
    state.poi = () => ({ data: { ...KAREAH, location: { ...KAREAH.location, slug: 'Kareah', canonical_slug: 'starmapobject.securitypostkareah' } } })
    setup('/poi/Kareah')
    expect(where()).toBe('/poi/Kareah')
    expect(screen.getByRole('link', { name: /Pembroke Helmet/ })).toHaveAttribute('href', '/loot/h1/detail')
  })

  it('asks for the places inside by the canonical address, and shows nothing when there are none', () => {
    state.poi = () => ({ data: { ...KAREAH, location: { ...KAREAH.location, slug: 'Kareah', canonical_slug: 'starmapobject.securitypostkareah' } } })
    state.children = (slug) => (slug === 'starmapobject.securitypostkareah' ? { data: CHILDREN } : { error: 'Not found', errorStatus: 404 })
    setup('/poi/Kareah')
    expect(screen.getByRole('list', { name: 'Places inside Security Post Kareah' })).toBeInTheDocument()
  })

  it('treats a place with no list of places inside as having none', () => {
    state.children = () => ({ error: 'Not found', errorStatus: 404 })
    setup('/poi/Kareah')
    expect(screen.queryByRole('list', { name: /Places inside/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows the loot of a place that is not on the star map, such as a cave', () => {
    state.poi = () => ({ error: 'Not found', errorStatus: 404 })
    setup('/poi/Cave_Daymar_Rich')
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Locations' })).toHaveAttribute('href', '/poi')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Daymar/)
    expect(screen.getByRole('link', { name: /Arclight Pistol/ })).toHaveAttribute('href', '/loot/k1/detail')
    expect(screen.getByText('9.3%')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/undefined|NaN/)
  })

  it('says there is no such place when neither the star map nor the loot data has it', () => {
    state.poi = () => ({ error: 'Not found', errorStatus: 404 })
    state.container = { data: { items: [] } }
    setup('/poi/Nowhere')
    expect(screen.getByText('No such location')).toBeInTheDocument()
  })

  it('offers a retry when the loot of a place off the star map does not load', () => {
    state.poi = () => ({ error: 'Not found', errorStatus: 404 })
    state.container = { error: 'Request failed' }
    setup('/poi/Cave_Daymar_Rich')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch.container).toHaveBeenCalled()
  })

  it('shows an error with a retry when the place does not load', () => {
    state.poi = () => ({ error: 'Request failed' })
    setup('/poi/Kareah')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch.poi).toHaveBeenCalled()
  })

  it('says so when there is no such place', () => {
    state.poi = () => ({ data: null })
    setup('/poi/Nowhere')
    expect(screen.getByText('No such location')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse locations' })).toHaveAttribute('href', '/poi')
  })

  it('shows a retry for the places inside when only that list fails', () => {
    state.children = () => ({ error: 'Request failed' })
    setup('/poi/Kareah')
    expect(screen.getByRole('heading', { level: 1, name: 'Security Post Kareah' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch.children).toHaveBeenCalled()
  })

  it('offers a retry when one section could not be read', () => {
    state.poi = () => ({ data: { ...KAREAH, shops: { count: 0, partial: true, data: [], note: 'x' } } })
    setup('/poi/Kareah')
    expect(screen.getByText("The shops here didn't load")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch.poi).toHaveBeenCalled()
  })
})

describe('a shop', () => {
  it('names the shop, links its stock to item pages and keeps the search in the address', () => {
    setup('/poi/shop/kareah-armory')
    expect(screen.getByRole('heading', { level: 1, name: 'Kareah Armory' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Locations' })).toHaveAttribute('href', '/poi')
    expect(screen.getByRole('link', { name: /P4-AR Rifle/ })).toHaveAttribute('href', '/loot/r1/detail')
    expect(screen.getByText('Odd Crate').closest('a')).toBeNull()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search this shop' }), { target: { value: 'rifle' } })
    expect(where()).toBe('/poi/shop/kareah-armory?q=rifle')
    expect(screen.queryByText('Odd Crate')).not.toBeInTheDocument()
  })

  it('opens with the old address filters', () => {
    setup('/poi/shop/kareah-armory?cat=unknown')
    expect(screen.getByLabelText('Kind')).toHaveValue('unknown')
    expect(screen.queryByRole('link', { name: /P4-AR Rifle/ })).not.toBeInTheDocument()
  })

  it('shows an error with a retry when the stock does not load', () => {
    state.shop = { error: 'Request failed' }
    setup('/poi/shop/kareah-armory')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch.shop).toHaveBeenCalled()
  })
})

describe('an NPC faction address', () => {
  it('sends the old faction address to that faction’s NPC loadouts', () => {
    setup('/poi/npc/advocacy')
    expect(where()).toBe('/npc-loadouts?faction=advocacy')
  })
})

describe('every place inside a location', () => {
  it('lists them with a breadcrumb back and keeps search and the activity filter in the address', () => {
    setup('/poi/at/Kareah')
    expect(screen.getByRole('heading', { level: 1, name: 'Places inside Security Post Kareah' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Security Post Kareah' })).toHaveAttribute('href', '/poi/Kareah')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Only places with shops, missions or loot' }))
    expect(where()).toBe('/poi/at/Kareah?active=1')
    expect(screen.queryByRole('link', { name: /Kareah Roof/ })).not.toBeInTheDocument()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search places' }), { target: { value: 'zzz' } })
    expect(screen.getByText('No place matches')).toBeInTheDocument()
  })

  it('shows an error with a retry', () => {
    state.children = () => ({ error: 'Request failed' })
    setup('/poi/at/Kareah')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch.children).toHaveBeenCalled()
  })
})
