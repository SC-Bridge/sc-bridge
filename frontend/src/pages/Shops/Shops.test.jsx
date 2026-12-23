// /shops on the Showroom kit (UX overhaul plan 33). Replaces the old page's
// slide-over test (ShopRenders.test.jsx): a shop now opens its own page,
// /poi/shop/:slug, which plan 30 built and tests.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

const SHOPS = [
  { id: 1, slug: 'tammany-lorville', display_name: 'Tammany and Sons', shop_type: 'clothing', item_count: 40, location_name: 'Lorville' },
  { id: 2, slug: 'casaba-area18', display_name: 'Casaba Outlet', shop_type: 'clothing', item_count: 30, location_name: 'Area18' },
  { id: 3, slug: 'empty', display_name: 'Empty Kiosk', shop_type: 'general', item_count: 0, location_name: 'Lorville' },
  { id: 4, slug: 'astro', display_name: 'Astro Armada', shop_type: 'ships', item_count: 12, location_name: 'Area18' },
  { id: 5, slug: 'olisar', display_name: 'Olisar Kiosk', shop_type: 'weapons', item_count: 5, location_name: 'Port Olisar' },
  { id: 6, slug: 'drifter', display_name: 'Drifter', shop_type: 'general', item_count: 3, location_name: null },
]

const state = {}
const refetch = vi.fn()
vi.mock('../../hooks/useAPI', () => ({
  useAPI: () => ({ data: null, loading: false, error: null, refetch, ...state.shops }),
}))

import Shops from './index'

function Where() {
  const loc = useLocation()
  return <p data-testid="where">{loc.pathname}{loc.search}</p>
}
function setup(url = '/shops') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/shops" element={<Shops />} />
        <Route path="*" element={null} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}
const shopList = () => screen.getByRole('list', { name: 'Shops' })

beforeEach(() => {
  window.scrollTo = vi.fn()
  state.shops = { data: SHOPS }
  refetch.mockClear()
})

describe('Shops', () => {
  it('shows loading while the shops load', () => {
    state.shops = { data: null, loading: true }
    setup()
    expect(screen.getByText('Loading shops')).toBeInTheDocument()
  })

  it('shows an error with a retry, not a blank page', () => {
    state.shops = { data: null, error: 'boom' }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    setup()
    expect(screen.getByText("The shop list didn't load")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(refetch).toHaveBeenCalled()
  })

  it('lists the shops that stock something, each shop and place a link', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Shops' })).toBeInTheDocument()
    expect(screen.getByText(/5 shops/)).toBeInTheDocument()
    expect(within(shopList()).queryByText('Empty Kiosk')).toBeNull()
    expect(within(shopList()).getByRole('link', { name: 'Tammany and Sons' })).toHaveAttribute('href', '/poi/shop/tammany-lorville')
    expect(within(shopList()).getByRole('link', { name: 'Stanton, Hurston, Lorville' })).toHaveAttribute('href', '/poi/lorville')
    expect(within(shopList()).getByText('40 items')).toBeInTheDocument()
    // A place with no page of its own is plain text.
    expect(within(shopList()).getByText('Port Olisar').closest('a')).toBeNull()
    expect(within(shopList()).getByText('Place not listed')).toBeInTheDocument()
  })

  it('keeps the old ?type link from a ship page working', () => {
    setup('/shops?type=ships')
    expect(within(shopList()).getAllByRole('listitem')).toHaveLength(1)
    expect(within(shopList()).getByText('Astro Armada')).toBeInTheDocument()
  })

  it('shows every shop for an old type no shop has', () => {
    setup('/shops?type=admin')
    expect(within(shopList()).getAllByRole('listitem')).toHaveLength(5)
  })

  it('keeps the old ?loc and ?q filters', () => {
    setup('/shops?loc=Area18')
    expect(within(shopList()).getAllByRole('listitem')).toHaveLength(2)
  })

  it('filters to shops with no place listed', () => {
    setup('/shops?loc=unlocated')
    expect(within(shopList()).getAllByRole('listitem')).toHaveLength(1)
    expect(within(shopList()).getByText('Drifter')).toBeInTheDocument()
  })

  it('searches shops and keeps the search in the address', () => {
    setup()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search shops' }), { target: { value: 'casaba' } })
    expect(within(shopList()).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByTestId('where')).toHaveTextContent('/shops?q=casaba')
  })

  it('sends an item search to the Item Finder', () => {
    setup()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find an item' }), { target: { value: 'Karna rifle' } })
    fireEvent.click(screen.getByRole('button', { name: 'Find where to buy it' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/loot?q=Karna+rifle')
  })

  it('offers to clear the filters when nothing matches', () => {
    setup('/shops?q=nothing-like-this')
    expect(screen.getByText('No shop matches')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(within(shopList()).getAllByRole('listitem')).toHaveLength(5)
  })

  it('pages a long list, keeping the page in the address', () => {
    state.shops = {
      data: Array.from({ length: 60 }, (_, i) => ({
        id: i + 1, slug: `s${i}`, display_name: `Shop ${String(i).padStart(2, '0')}`, shop_type: 'general', item_count: 1, location_name: 'Lorville',
      })),
    }
    setup()
    expect(within(shopList()).getAllByRole('listitem')).toHaveLength(50)
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/shops?page=2')
    expect(within(shopList()).getAllByRole('listitem')).toHaveLength(10)
  })
})
