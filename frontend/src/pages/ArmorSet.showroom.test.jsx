import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import ArmorSetDetail from './ArmorSetDetail'

// Armour set as a Showroom page (UX overhaul plan 23): the whole set on one
// stage, and every piece one click away on its own detail page.

const R = { hash: 'set0', width: 592, height: 1508, view: 'worn_male' }

const resist = (v, stun) => ({
  resist_physical: v, resist_energy: v, resist_distortion: v, resist_thermal: v, resist_biochemical: v, resist_stun: stun,
})

const piece = (uuid, name, extra = {}) => ({
  uuid, name, category: 'armour', sub_type: 'Heavy', rarity: 'Common',
  item_details: resist(0.6, 0.4),
  locations: { containers: [], shops: [], npcs: [], contracts: [] },
  ...extra,
})

const SET = {
  setName: 'Antium', manufacturer: 'Quirinus Tech',
  render: R, render_item_key: 'qrt_arms,qrt_core',
  pieces: [
    piece('p-legs', 'Antium Legs', { locations: { containers: [{ location_key: 'Pyro_Ruin', per_container: 0.03 }], shops: [], npcs: [], contracts: [] } }),
    piece('p-helmet', 'Antium Helmet', {
      category: 'helmet',
      locations: {
        containers: [{ location_key: 'Pyro_Ruin', per_container: 0.02 }, { location_key: 'Stanton1_Shubin', per_container: 0.5 }],
        shops: [{ location_key: 's1' }, { location_key: 's2' }],
        npcs: [{ actor: 'Criminal_Guard_Heavy_01', faction: 'criminal_gang', faction_code: 'criminal_gang' }],
        contracts: [],
      },
    }),
    piece('p-core', 'Antium Core', { locations: { containers: [{ location_key: 'Pyro_Ruin', per_container: 0.01 }], shops: [], npcs: [], contracts: [] } }),
  ],
  awardingContracts: [{ id: 42, title: 'Clear the outpost' }],
}

const { state, api } = vi.hoisted(() => ({
  state: { set: null, session: null, collection: [] },
  api: { setLootCollectionQuantity: vi.fn(() => Promise.resolve()) },
}))

const refetch = vi.fn()
const ready = (data) => ({ data, loading: false, error: null, errorStatus: null, refetch })

vi.mock('../hooks/useAPI', () => ({
  useLootSet: () => state.set,
  useLootCollection: (on) => ready(on ? state.collection : null),
  ...api,
}))

vi.mock('../lib/auth-client', () => ({ useSession: () => ({ data: state.session }) }))

vi.mock('../hooks/useRenderVariants', () => ({
  useRenderVariants: () => ({ variants: [], loading: false, error: null }),
}))

function page(path = '/loot/sets/antium') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="/loot/sets/:setSlug" element={<ArmorSetDetail />} /></Routes>
    </MemoryRouter>,
  )
}

const section = (name) => screen.getByRole('region', { name })
const list = (name) => screen.getByRole('list', { name })

beforeEach(() => {
  state.set = ready(SET)
  state.session = null
  state.collection = []
  refetch.mockClear()
  api.setLootCollectionQuantity.mockClear()
})

describe('Armour set: page', () => {
  it('names the set on the shared detail layout, with where it sits', () => {
    page()
    expect(screen.getByRole('heading', { level: 1, name: 'Antium' })).toBeInTheDocument()
    expect(screen.getByText('Quirinus Tech')).toBeInTheDocument()
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Item Finder' })).toHaveAttribute('href', '/loot')
    expect(within(crumbs).getByRole('link', { name: 'Armour' })).toHaveAttribute('href', '/loot?category=armour')
  })

  it('shows the whole set as one figure', () => {
    page()
    const img = screen.getByRole('img', { name: 'Antium' })
    expect(img).toHaveAttribute('src', 'https://renders.scbridge.app/set0/2048.webp')
    expect(img.className).toMatch(/(^|\s)object-contain(\s|$)/)
  })

  it('shows the resistance each piece gives as six large numbers', () => {
    page()
    const numbers = within(section('Set summary')).getAllByRole('definition')
    expect(numbers.map((d) => d.textContent)).toEqual(['40%', '40%', '40%', '40%', '40%', '60%'])
    expect(within(section('Set summary')).getByText('Armour set, 3 pieces. Resistances are for each piece.')).toBeInTheDocument()
  })

  it('links every piece to its own detail page, head to toe', () => {
    page()
    const links = within(list('Pieces')).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/loot/p-helmet/detail', '/loot/p-core/detail', '/loot/p-legs/detail',
    ])
    expect(links[0]).toHaveTextContent('Antium Helmet')
    expect(links[0]).toHaveTextContent('Helmet, Heavy, Common')
  })

  it('opens the large view from the stage', async () => {
    page()
    await userEvent.click(screen.getByRole('button', { name: 'Open large view' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

describe('Armour set: where to find it', () => {
  it('puts places that drop more of the set first, each linked', () => {
    page()
    const links = within(list('Places')).getAllByRole('link')
    expect(links[0]).toHaveAttribute('href', '/poi/Pyro_Ruin')
    expect(links[0]).toHaveTextContent('All 3 pieces')
    expect(links[1]).toHaveAttribute('href', '/poi/Stanton1_Shubin')
    expect(links[1]).toHaveTextContent('Helmet')
  })

  it('sends a sold piece to its own page for shops and prices', () => {
    page()
    const link = within(list('Shops')).getByRole('link')
    expect(link).toHaveAttribute('href', '/loot/p-helmet/detail')
    expect(link).toHaveTextContent('Sold in 2 shops')
  })

  it('links NPCs and the contracts that award the set', () => {
    page()
    expect(within(list('NPCs')).getByRole('link')).toHaveAttribute('href', expect.stringMatching(/^\/npc-loadouts\?faction=criminal_gang/))
    expect(within(list('Missions')).getByRole('link', { name: /Clear the outpost/ })).toHaveAttribute('href', '/missions?view=all&highlight=42')
  })
})

describe('Armour set: collection', () => {
  it('shows no collection controls when signed out', () => {
    page()
    expect(screen.queryByRole('group', { name: /^Collected,/ })).toBeNull()
  })

  it('counts each piece collected and saves a change', async () => {
    state.session = { user: { id: 'u' } }
    state.collection = [{ loot_uuid: 'p-core', quantity: 2 }]
    page()
    expect(screen.getByText('You have 1 of 3 pieces.')).toBeInTheDocument()
    const core = screen.getByRole('group', { name: 'Collected, Antium Core' })
    expect(core).toHaveTextContent('2')
    await userEvent.click(within(core).getByRole('button', { name: 'One more, Collected, Antium Core' }))
    expect(api.setLootCollectionQuantity).toHaveBeenCalledWith('p-core', 3)
    expect(refetch).toHaveBeenCalled()
  })

  it('says so when a collection change fails', async () => {
    state.session = { user: { id: 'u' } }
    api.setLootCollectionQuantity.mockRejectedValueOnce(new Error('nope'))
    page()
    await userEvent.click(screen.getByRole('button', { name: 'One more, Collected, Antium Helmet' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Your collection didn't update. Try again.")
  })
})

describe('Armour set: states', () => {
  it('shows a loading state', () => {
    state.set = { data: null, loading: true, error: null, errorStatus: null, refetch }
    page()
    expect(screen.getByText('Loading armour set').closest('[role="status"]')).toBeInTheDocument()
  })

  it('says when there is no such set', () => {
    state.set = { data: null, loading: false, error: 'Not found', errorStatus: 404, refetch }
    page()
    expect(screen.getByRole('heading', { name: 'Set not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All armour' })).toHaveAttribute('href', '/loot?category=armour')
  })

  it('offers a retry when the set fails to load', async () => {
    state.set = { data: null, loading: false, error: 'Network error', errorStatus: 500, refetch }
    page()
    await userEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(refetch).toHaveBeenCalled()
  })

  it('never prints undefined or NaN for a set with sparse data', () => {
    state.set = ready({
      setName: 'Bare', manufacturer: null, render: null, render_item_key: null, awardingContracts: [],
      pieces: [{ uuid: 'b1', name: 'Bare Arms', category: 'armour', item_details: null, locations: {} }],
    })
    page()
    expect(document.body.textContent).not.toMatch(/undefined|NaN|N\/A/)
    expect(screen.queryByRole('button', { name: 'Open large view' })).toBeNull()
  })
})
