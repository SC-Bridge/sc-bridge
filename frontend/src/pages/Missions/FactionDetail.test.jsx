// /missions/faction/:slug on the Showroom kit (UX overhaul plan 32). The old
// page had no tests of its own.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

const FACTION = {
  faction: { slug: 'headhunters', display_name: 'Headhunters', guild: 'thecouncil_guild', focus: 'Piracy, Racketeering', description: 'One of the oldest gangs in Pyro.', leadership: 'Kima Farrell', is_lawful: 0 },
  systems: ['Pyro'],
  stats: { mission_count: 3, blueprint_count: 12 },
  generators: [
    { key: 'headhunters_shipambush', mission_type: 'Ambush', blueprint_pools: [{ blueprints: [{ id: 1 }, { id: 2 }] }] },
  ],
  pu_missions: [
    { id: 100097, title: 'Reputation Management', description: 'Loud.', reward_amount: 12000, reward_currency: 'aUEC', category: 'mercenary' },
  ],
  contracts: [
    { id: 94601, title: 'Armor with horn and string', category: 'Small Items', reward_amount: 0, reward_text: 'Ana Core Endro' },
  ],
  prerequisites: {},
  rep_requirements: {},
  rep_ladder: { scope_name: 'Affinity', standings: [{ name: 'Hated', min_reputation: -10000, is_gated: 0, perks: [] }, { name: 'Exalted', min_reputation: 10000, is_gated: 0, perks: [] }] },
}

const state = {}
const refetch = vi.fn()
vi.mock('../../hooks/useAPI', () => ({
  useFactionDetail: () => ({ data: null, loading: false, error: null, refetch, ...state.faction }),
}))

import FactionDetail from './FactionDetail'

function Where() {
  const loc = useLocation()
  return <p data-testid="where">{loc.pathname}{loc.search}</p>
}
const where = () => decodeURIComponent(screen.getByTestId('where').textContent)

function setup(url = '/missions/faction/headhunters') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/missions/faction/:slug" element={<><FactionDetail /><Where /></>} />
        <Route path="/missions/:key" element={<Where />} />
        <Route path="/missions" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  state.faction = { data: FACTION }
  refetch.mockClear()
})

describe('faction page', () => {
  it('names the faction with its facts and numbers', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Headhunters' })).toBeInTheDocument()
    expect(screen.getByText('The Council')).toBeInTheDocument()
    expect(screen.getByText('Unlawful')).toBeInTheDocument()
    expect(screen.getByText('One of the oldest gangs in Pyro.')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/undefined|NaN|null/)
  })

  it('lists its missions as links', () => {
    setup()
    const types = screen.getByRole('list', { name: 'Mission types from Headhunters' })
    expect(within(types).getByRole('link', { name: /Ambush/ })).toHaveAttribute('href', '/missions/headhunters_shipambush')
    const missions = screen.getByRole('list', { name: 'Missions from Headhunters' })
    expect(within(missions).getByRole('link', { name: /Reputation Management/ })).toHaveAttribute('href', '/missions?highlight=m-100097')
    expect(within(missions).getByRole('link', { name: /Armor with horn and string/ })).toHaveAttribute('href', '/missions?highlight=94601')
  })

  it('filters by type, kept in the address as before', () => {
    setup()
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'mercenary' } })
    expect(where()).toBe('/missions/faction/headhunters?type=mercenary')
    expect(screen.queryByRole('list', { name: 'Mission types from Headhunters' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Missions from Headhunters' })).getAllByRole('link')).toHaveLength(1)
  })

  it('shows the chosen type in the menu whatever the case in the address', () => {
    setup('/missions/faction/headhunters?type=MERCENARY')
    expect(screen.getByLabelText('Type')).toHaveValue('mercenary')
    expect(within(screen.getByRole('list', { name: 'Missions from Headhunters' })).getAllByRole('link')).toHaveLength(1)
  })

  it('says so when a type has nothing, with a way back', () => {
    setup('/missions/faction/headhunters?type=Nope')
    expect(screen.getByText('No missions of this type')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show every type' }))
    expect(where()).toBe('/missions/faction/headhunters')
  })

  it('shows the reputation ranks when asked', () => {
    setup()
    const ranks = screen.getByText('Affinity reputation ranks').closest('details')
    ranks.open = true
    fireEvent(ranks, new Event('toggle'))
    expect(within(ranks).getByText('Exalted')).toBeInTheDocument()
  })

  it('sends an old ?mission= link where that mission now lives', () => {
    setup('/missions/faction/headhunters?mission=gen-headhunters_shipambush')
    expect(where()).toBe('/missions/headhunters_shipambush')
  })

  it('sends an old board mission link to the list, opened', () => {
    setup('/missions/faction/headhunters?mission=pu-100097')
    expect(where()).toBe('/missions?highlight=m-100097')
  })

  it('says so when there is no such faction', () => {
    state.faction = { data: null, error: 'Not found', errorStatus: 404 }
    setup('/missions/faction/nope')
    expect(screen.getByText('No such faction')).toBeInTheDocument()
  })

  it('offers a retry when it fails to load', () => {
    state.faction = { data: null, error: 'boom' }
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalled()
  })
})
