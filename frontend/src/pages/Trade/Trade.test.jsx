// /trade on the Showroom kit (UX overhaul plan 34). The old page had no tests.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

const listing = (o) => ({ item_uuid: 'u', buy_price: null, sell_price: null, base_inventory: 500, max_inventory: 900, shop_name: 'Admin', shop_slug: 'admin', shop_display_name: 'Admin Levski', location_label: 'Levski', ...o })
const DATA = {
  commodities: [
    { id: 1, slug: 'agricium', name: 'Agricium', category: 'metals', type_name: 'Metal', is_raw: 0, scu_per_unit: 0.01, listings: [
      listing({ buy_price: 25.34 }),
      listing({ shop_display_name: 'Admin Rest Stop', location_label: 'Rest Stops', sell_price: 26.1 }),
    ] },
    { id: 2, slug: 'distilledspirits', name: 'Distilled Spirits', category: 'vice', listings: [listing({ buy_price: 4.5 })] },
    { id: 3, slug: 'quantainium', name: 'Quantainium', category: 'minerals', listings: [] },
  ],
  locations: ['Levski', 'Rest Stops'],
}

const state = {}
const refetch = vi.fn()
vi.mock('../../hooks/useAPI', () => ({
  useAPI: () => ({ data: null, loading: false, error: null, refetch, ...state.trade }),
}))

import Trade from './index'

function Where() {
  const loc = useLocation()
  return <p data-testid="where">{loc.pathname}{loc.search}</p>
}
function setup(url = '/trade') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/trade" element={<Trade />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}
const list = () => screen.getByRole('list', { name: 'Commodities' })

beforeEach(() => {
  state.trade = { data: DATA }
  refetch.mockClear()
})

describe('Trade', () => {
  it('shows loading while prices load', () => {
    state.trade = { data: null, loading: true }
    setup()
    expect(screen.getByText('Loading prices')).toBeInTheDocument()
  })

  it('shows an error with a retry, not a blank page', () => {
    state.trade = { data: null, error: 'boom' }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    setup()
    expect(screen.getByText("Commodity prices didn't load")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(refetch).toHaveBeenCalled()
  })

  it('lists commodities with a price, each with its best buy and best sell', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Trade' })).toBeInTheDocument()
    const rows = within(list()).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    const agricium = within(list()).getByRole('link', { name: /Agricium/ })
    expect(within(agricium).getByText('25.34 aUEC')).toBeInTheDocument()
    expect(within(agricium).getByText('26.10 aUEC')).toBeInTheDocument()
    expect(agricium).toHaveAttribute('href', '/trade?commodity=agricium')
  })

  it('shows commodities with no price on request, keeping it in the address', () => {
    setup()
    fireEvent.click(screen.getByRole('checkbox', { name: /1 commodity with no known price/ }))
    expect(within(list()).getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByTestId('where')).toHaveTextContent('/trade?unpriced=1')
  })

  it('opens the full price table from the address', () => {
    setup('/trade?commodity=agricium')
    const dialog = screen.getByRole('dialog', { name: 'Agricium' })
    const table = within(dialog).getByRole('table', { name: 'Agricium prices' })
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    expect(within(table).getByRole('link', { name: 'Levski' })).toHaveAttribute('href', '/poi/levski')
    expect(within(dialog).getByText('Best buy')).toBeInTheDocument()
  })

  it('closes the table and keeps the filters', () => {
    setup('/trade?cat=metals&commodity=agricium')
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.getByTestId('where')).toHaveTextContent('/trade?cat=metals')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('says when a commodity has no known price', () => {
    setup('/trade?commodity=quantainium')
    expect(within(screen.getByRole('dialog', { name: 'Quantainium' })).getByText('No known price')).toBeInTheDocument()
  })

  it('opens nothing for a commodity that does not exist', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    setup('/trade?commodity=nope')
    expect(screen.queryByRole('dialog')).toBeNull()
    warn.mockRestore()
  })

  it('keeps the old ?cat, ?loc, ?trade and ?q links', () => {
    setup('/trade?cat=vice')
    expect(within(list()).getAllByRole('listitem')).toHaveLength(1)
  })

  it('filters by what can be sold', () => {
    setup('/trade?trade=sell')
    expect(within(list()).getAllByRole('listitem')).toHaveLength(1)
    expect(within(list()).getByText('Agricium')).toBeInTheDocument()
  })

  it('searches and keeps the search in the address', () => {
    setup()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search commodities' }), { target: { value: 'spirit' } })
    expect(within(list()).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByTestId('where')).toHaveTextContent('/trade?q=spirit')
  })

  it('offers to clear the filters when nothing matches', () => {
    setup('/trade?q=nothing-like-this')
    expect(screen.getByText('No commodity matches')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(within(list()).getAllByRole('listitem')).toHaveLength(2)
  })
})
