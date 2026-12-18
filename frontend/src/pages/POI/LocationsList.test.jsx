// /poi on the Showroom kit (UX overhaul plan 29).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

const LOCATIONS = {
  containers: [
    { key: 'Cave_Daymar_Rich', itemCount: 1500, rarities: { Legendary: 2 } },
    { key: 'caves/Loot_Caves_Occupied_Sand_Pyro', itemCount: 40, rarities: { Rare: 1 } },
    { key: 'ColonialOutpost_Indy', itemCount: 120, rarities: { Common: 4 } },
    { key: 'Kareah', itemCount: 9, rarities: { Uncommon: 1 } },
  ],
  shops: [{ key: 'x', itemCount: 1 }],
  npcs: [
    { key: 'ninetails', name: 'Nine Tails', itemCount: 12, rarities: { Epic: 1 } },
    { key: 'advocacy', name: 'Advocacy', itemCount: 3 },
  ],
}
const SHOPS = [
  { id: 1, slug: 'cubby-lorville', display_name: 'Cubby Blast', shop_type: 'weapons', item_count: 40, location_name: 'Lorville' },
  { id: 2, slug: 'ruin-gear', display_name: 'Ruin Gear', shop_type: 'fps', item_count: 10, location_name: 'Ruin Station' },
]
const STOCK = [
  { item_uuid: 'r1', resolved_name: 'P4-AR Rifle', buy_price: 1200, sell_price: null, loot_uuid: 'r1', render: null },
  { item_uuid: 's1', resolved_name: 'Aurora MR', buy_price: 0, sell_price: 300, loot_uuid: null, render: null },
]

const state = {}
const refetch = { locations: vi.fn(), shops: vi.fn(), stock: vi.fn() }

vi.mock('../../hooks/useAPI', () => ({
  useLootLocations: () => ({ data: null, loading: false, error: null, refetch: refetch.locations, ...state.locations }),
  useAPI: (path, opts) => {
    if (opts?.skip || !path) return { data: null, loading: false, error: null, refetch: vi.fn() }
    if (path === '/gamedata/shops') return { data: null, loading: false, error: null, refetch: refetch.shops, ...state.shops }
    return { data: null, loading: false, error: null, refetch: refetch.stock, ...state.stock, path }
  },
}))

import LocationsList from './index'

function Where() {
  const loc = useLocation()
  return <p data-testid="where">{loc.pathname}{loc.search}</p>
}

function setup(path = '/poi') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/poi" element={<LocationsList />} />
        <Route path="*" element={null} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('where').textContent

beforeEach(() => {
  state.locations = { data: LOCATIONS }
  state.shops = { data: SHOPS }
  state.stock = { data: STOCK }
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('loot locations', () => {
  it('opens on loot locations as tiles linking to each location', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Locations' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Loot locations', selected: true })).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Loot locations' })
    expect(list).toHaveAttribute('data-view', 'tiles')
    const cave = within(list).getByRole('link', { name: /Daymar/ })
    expect(cave).toHaveAttribute('href', '/poi/Cave_Daymar_Rich')
    expect(cave).toHaveTextContent('Cave in Stanton')
    expect(cave).toHaveTextContent('Finds up to legendary')
    expect(cave).toHaveTextContent('1,500')
    expect(screen.getByText('4 locations')).toBeInTheDocument()
  })

  it('keeps type and system in the address, keeping any-system locations listed', () => {
    setup()
    fireEvent.change(screen.getAllByLabelText('Type')[0], { target: { value: 'cave' } })
    expect(where()).toBe('/poi?group=cave')
    expect(screen.getByText('2 locations')).toBeInTheDocument()

    fireEvent.change(screen.getAllByLabelText('Type')[0], { target: { value: 'all' } })
    fireEvent.change(screen.getAllByLabelText('System')[0], { target: { value: 'pyro' } })
    expect(where()).toBe('/poi?system=pyro')
    const list = screen.getByRole('list', { name: 'Loot locations' })
    expect(within(list).queryByRole('link', { name: /Daymar/ })).not.toBeInTheDocument()
    expect(within(list).getByRole('link', { name: /Kareah/ })).toBeInTheDocument()
    expect(screen.getByText(/2 locations that can be in any system are listed too/)).toBeInTheDocument()
  })

  it('opens filtered from the address, as rows, and searches', () => {
    setup('/poi?group=cave&view=rows&q=sand')
    const list = screen.getByRole('list', { name: 'Loot locations' })
    expect(list).toHaveAttribute('data-view', 'rows')
    expect(within(list).getAllByRole('link')).toHaveLength(1)
    expect(screen.getByLabelText('Search locations')).toHaveValue('sand')
  })

  it('says so when nothing matches, with a way to clear the filters', () => {
    setup('/poi?q=zzz')
    expect(screen.getByRole('heading', { name: 'No location matches' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(where()).toBe('/poi')
  })

  it('shows loading, then an error with a retry', () => {
    state.locations = { loading: true }
    const { unmount } = render(<MemoryRouter initialEntries={['/poi']}><LocationsList /></MemoryRouter>)
    expect(screen.getByRole('status')).toHaveTextContent(/Loading locations/)
    unmount()
    state.locations = { error: 'boom' }
    setup()
    expect(screen.getByRole('alert')).toHaveTextContent("The location list didn't load")
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch.locations).toHaveBeenCalled()
  })
})

describe('tabs', () => {
  it('switches tab in the address, dropping the other tab\'s filters', () => {
    setup('/poi?group=cave&q=day')
    fireEvent.click(screen.getByRole('tab', { name: 'NPC factions' }))
    expect(where()).toBe('/poi?section=npcs')
    const list = screen.getByRole('list', { name: 'NPC factions' })
    expect(within(list).getByRole('link', { name: /Nine Tails/ })).toHaveAttribute('href', '/npc-loadouts?faction=ninetails')
  })

  it('keeps the old faction search address working', () => {
    setup('/poi?section=npcs&q=nine')
    const list = screen.getByRole('list', { name: 'NPC factions' })
    expect(within(list).getAllByRole('link')).toHaveLength(1)
  })
})

describe('shops', () => {
  it('lists shops by place, filters by system and type in the address', () => {
    setup('/poi?section=shops')
    const list = screen.getByRole('list', { name: 'Shops' })
    expect(within(list).getByRole('button', { name: /Cubby Blast/ })).toHaveTextContent('Stanton, Hurston, Lorville')
    fireEvent.change(screen.getAllByLabelText('System')[0], { target: { value: 'pyro' } })
    expect(where()).toBe('/poi?section=shops&system=pyro')
    expect(within(screen.getByRole('list', { name: 'Shops' })).queryByRole('button', { name: /Cubby Blast/ })).not.toBeInTheDocument()
    fireEvent.change(screen.getAllByLabelText('Shop type')[0], { target: { value: 'weapons' } })
    expect(where()).toBe('/poi?section=shops&system=pyro&shoptype=weapons')
    expect(screen.getByRole('heading', { name: 'No shop matches' })).toBeInTheDocument()
  })

  it('opens a shop\'s stock in a dialog, each loot item linking to its page', () => {
    setup('/poi?section=shops')
    fireEvent.click(screen.getByRole('button', { name: /Cubby Blast/ }))
    const dialog = screen.getByRole('dialog', { name: 'Cubby Blast' })
    expect(within(dialog).getByRole('link', { name: /P4-AR Rifle/ })).toHaveAttribute('href', '/loot/r1/detail')
    expect(dialog).toHaveTextContent('1,200 aUEC')
    expect(within(dialog).getByText('Aurora MR').closest('a')).toBeNull()
    expect(dialog).toHaveTextContent('300 aUEC')
  })

  it('shows an error with a retry when the shop list fails', () => {
    state.shops = { error: 'boom' }
    setup('/poi?section=shops')
    expect(screen.getByRole('alert')).toHaveTextContent("The shop list didn't load")
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch.shops).toHaveBeenCalled()
  })
})
