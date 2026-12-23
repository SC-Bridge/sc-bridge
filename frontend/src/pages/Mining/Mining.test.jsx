// /mining on the Showroom kit (UX overhaul plan 35). Replaces the card tests
// in EquipmentRenders.test.jsx (the cards are gone; the tile shows the render).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

const RENDER = { hash: 'm1m1m1m1m1m1m1m1', width: 1024, height: 768, view: 'iso' }
const DATA = {
  elements: [
    { id: 10, name: 'Iron Ore', class_name: 'iron_ore', category: 'Ore', instability: 350, resistance: 0.5 },
    { id: 11, name: 'Quantainium Raw', class_name: 'quantainium_raw', category: 'Volatile', instability: 900, resistance: 0.95 },
  ],
  compositions: [
    { id: 1, uuid: 'c-iron', name: 'Asteroid (M-Type)', class_name: 'Asteroid_MType_Iron', rock_type: 'asteroid_mtype', composition_json: JSON.stringify([{ element: 'iron_ore', min_pct: 20, max_pct: 60, probability: 1 }]) },
  ],
  locations: [
    { id: 1, name: 'HPP_Pyro_AkiroCluster', system: 'Pyro', location_type: 'belt', deposits: JSON.stringify([{ rock_composition_uuid: 'c-iron' }]) },
    { id: 2, name: 'Daymar', system: 'Stanton', location_type: 'planet', deposits: '[]' },
  ],
  deposits: [],
  lasers: [{ id: 7, name: 'Arbor MH1', size: 1, manufacturer: 'Greycat', beam_dps: 1890, module_slots: 1, render: RENDER }],
  modules: [{ id: 3, name: 'Brandt Module', type: 'active', size: 1, charges: 5, render: null }],
  gadgets: [],
  refining: [{ id: 1, name: 'Cormack Method', speed: 'Normal', quality: 'Wasteful' }],
}

const state = {}
const refetch = vi.fn()
vi.mock('../../hooks/useAPI', () => ({
  useMining: () => ({ data: null, loading: false, error: null, refetch, ...state.mining }),
}))
vi.mock('./RockCalculator', () => ({ default: () => <p>rock calculator</p> }))

import Mining from './index'

function Where() {
  const loc = useLocation()
  return <p data-testid="where">{loc.pathname}{loc.search}</p>
}
function setup(url = '/mining') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/mining" element={<Mining />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  state.mining = { data: DATA }
  refetch.mockClear()
  window.scrollTo = vi.fn()
})

describe('Mining', () => {
  it('shows loading while the guide loads', () => {
    state.mining = { data: null, loading: true }
    setup()
    expect(screen.getByText('Loading mining data')).toBeInTheDocument()
  })

  it('shows an error with a retry, not a blank page', () => {
    state.mining = { data: null, error: 'boom' }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    setup()
    expect(screen.getByText("The mining guide didn't load")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(refetch).toHaveBeenCalled()
  })

  it('lists elements, each linked to its page with where it is', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Mining' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Elements' })).toHaveAttribute('aria-selected', 'true')
    const iron = within(screen.getByRole('list', { name: 'Elements' })).getByRole('link', { name: /Iron Ore/ })
    expect(iron).toHaveAttribute('href', '/mining/element/10')
    expect(iron).toHaveTextContent('At 1 place in Pyro')
  })

  it('lists places, each linked to its page with what it holds', () => {
    setup('/mining?tab=locations')
    const akiro = within(screen.getByRole('list', { name: 'Places' })).getByRole('link', { name: /Akiro Cluster/ })
    expect(akiro).toHaveAttribute('href', '/mining/location/1')
    expect(akiro).toHaveTextContent('Pyro, asteroid belt. Iron Ore')
  })

  it('shows equipment as tiles with the render, each linked to its page', () => {
    setup('/mining?tab=equipment')
    const laser = screen.getByRole('link', { name: /Arbor MH1/ })
    expect(laser).toHaveAttribute('href', '/mining/laser/7')
    expect(within(laser).getByAltText('Arbor MH1').getAttribute('src')).toBe('https://renders.scbridge.app/m1m1m1m1m1m1m1m1/512.webp')
    expect(screen.getByRole('link', { name: /Brandt Module/ })).toHaveAttribute('href', '/mining/module/3')
    expect(screen.queryByAltText('Brandt Module')).toBeNull()
  })

  it('keeps the old ?type and ?system links, in any case', () => {
    setup('/mining?type=ore&system=Pyro')
    expect(within(screen.getByRole('list', { name: 'Elements' })).getAllByRole('listitem')).toHaveLength(1)
    setup('/mining?tab=equipment&type=module')
    expect(screen.queryByRole('link', { name: /Arbor MH1/ })).toBeNull()
  })

  it('keeps the search when changing tab and drops the other filters', () => {
    setup('/mining?q=iron&system=Pyro')
    fireEvent.click(screen.getByRole('tab', { name: 'Places' }))
    const where = new URL(screen.getByTestId('where').textContent, 'http://x')
    expect(where.pathname).toBe('/mining')
    expect(Object.fromEntries(where.searchParams)).toEqual({ tab: 'locations', q: 'iron' })
  })

  it('leaves the rock calculator\'s address behind when changing tab', () => {
    setup('/mining?tab=calculator&ship=2&q=iron')
    fireEvent.click(screen.getByRole('tab', { name: 'Elements' }))
    const where = new URL(screen.getByTestId('where').textContent, 'http://x')
    expect(Object.fromEntries(where.searchParams)).toEqual({ q: 'iron' })
  })

  it('shows the rock types, each opening to its elements', () => {
    setup('/mining?tab=compositions')
    const details = screen.getByText('Asteroid (M-Type)').closest('details')
    details.open = true
    fireEvent(details, new Event('toggle'))
    const table = screen.getByRole('table', { name: 'Asteroid (M-Type) elements' })
    expect(within(table).getByRole('link', { name: 'Iron Ore' })).toHaveAttribute('href', '/mining/element/10')
    expect(within(table).getByText('20–60%')).toBeInTheDocument()
  })

  it('shows the refining processes', () => {
    setup('/mining?tab=refining')
    const table = screen.getByRole('table', { name: 'Refining processes' })
    expect(within(table).getByText('Cormack Method')).toBeInTheDocument()
    expect(within(table).getByText('Wasteful')).toBeInTheDocument()
  })

  it('keeps the rock calculator on its tab', () => {
    setup('/mining?tab=calculator')
    expect(screen.getByText('rock calculator')).toBeInTheDocument()
  })

  it('offers to clear the filters when nothing matches', () => {
    setup('/mining?q=nothing-like-this')
    expect(screen.getByText('No element matches')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(within(screen.getByRole('list', { name: 'Elements' })).getAllByRole('listitem')).toHaveLength(2)
  })
})
