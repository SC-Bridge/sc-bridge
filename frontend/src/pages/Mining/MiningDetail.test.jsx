// The mining detail pages on the Showroom kit (UX overhaul plan 36).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

const RENDER = { hash: 'm1m1m1m1m1m1m1m1', width: 1024, height: 768, view: 'iso' }
const DATA = {
  elements: [{ id: 10, name: 'Iron Ore', class_name: 'iron_ore', category: 'Ore', instability: 350, resistance: 0.5 }],
  compositions: [
    { id: 1, uuid: 'c-iron', name: 'Iron (Ore)', class_name: 'CommonShipMineables_Iron', rock_type: 'surface_ship', composition_json: JSON.stringify([{ element: 'iron_ore', min_pct: 20, max_pct: 60, probability: 1 }]) },
  ],
  locations: [
    { id: 2, name: 'Daymar', system: 'Stanton', location_type: 'planet', deposits: JSON.stringify([{ group_name: 'SpaceShip_Mineables', composition_guid: 'mining_common_iron', relative_probability: 30, clustering_preset_guid: '', rock_composition_uuid: 'c-iron' }]) },
  ],
  clustering_presets: [],
  quality_distributions: [{ id: 1, name: 'CommonShipMineable_QualityDistribution_Default', min_quality: 1, max_quality: 1000, mean: 250, stddev: 200 }],
  deposits: [],
  lasers: [{ id: 7, name: 'Arbor MH1', size: 1, manufacturer: 'Greycat', beam_dps: 1850, module_slots: 1, mod_resistance: 0.25, render: RENDER }],
  modules: [{ id: 3, name: 'Brandt Module', type: 'active', size: 1, render: null }],
  gadgets: [],
}

const state = {}
const refetch = vi.fn()
vi.mock('../../hooks/useAPI', () => ({
  useMining: () => ({ data: DATA, loading: false, error: null, refetch, ...state.mining }),
}))

import ElementDetail from './ElementDetail'
import LocationDetail from './LocationDetail'
import EquipmentDetail from './EquipmentDetail'

function setup(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/mining/element/:id" element={<ElementDetail />} />
        <Route path="/mining/location/:id" element={<LocationDetail />} />
        <Route path="/mining/:type/:id" element={<EquipmentDetail />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  for (const k of Object.keys(state)) delete state[k]
  refetch.mockClear()
})

describe('element page', () => {
  it('names the element, links back to its tab and to its places', () => {
    setup('/mining/element/10')
    expect(screen.getByRole('heading', { level: 1, name: 'Iron Ore' })).toBeTruthy()
    const crumbs = screen.getByRole('navigation', { name: /breadcrumb/i })
    expect(within(crumbs).getByRole('link', { name: 'Elements' }).getAttribute('href')).toBe('/mining?tab=ores')
    expect(screen.getByRole('link', { name: /Daymar/ }).getAttribute('href')).toBe('/mining/location/2')
    expect(screen.getAllByText('20–60%').length).toBeGreaterThan(0)
  })

  it('says when there is no such element', () => {
    setup('/mining/element/999')
    expect(screen.getByText('No such element')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'See every element' }).getAttribute('href')).toBe('/mining?tab=ores')
  })
})

describe('location page', () => {
  it('lists the elements, the rocks and the quality spread', () => {
    setup('/mining/location/2')
    expect(screen.getByRole('heading', { level: 1, name: 'Daymar' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Iron Ore/ }).getAttribute('href')).toBe('/mining/element/10')
    expect(screen.getByRole('heading', { name: 'Ship mining' })).toBeTruthy()
    expect(screen.getByRole('list', { name: 'Quality of common ship rocks' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Rock calculator' }).getAttribute('href')).toBe('/mining?tab=calculator')
  })

  it('says when there is no such place', () => {
    setup('/mining/location/999')
    expect(screen.getByText('No such place')).toBeTruthy()
  })
})

describe('equipment page', () => {
  it('shows the large render, numbers and modifiers', () => {
    setup('/mining/laser/7')
    expect(screen.getByAltText('Arbor MH1').getAttribute('src')).toBe('https://renders.scbridge.app/m1m1m1m1m1m1m1m1/2048.webp')
    expect(screen.getByText('Mining power')).toBeTruthy()
    expect(screen.getByText('Hurts: the rock resists more')).toBeTruthy()
    const crumbs = screen.getByRole('navigation', { name: /breadcrumb/i })
    expect(within(crumbs).getByRole('link', { name: 'Equipment' }).getAttribute('href')).toBe('/mining?tab=equipment&type=laser')
  })

  it('shows no image without a render, and says it has no modifiers', () => {
    setup('/mining/module/3')
    expect(screen.queryByAltText('Brandt Module')).toBeNull()
    expect(screen.getByText('This module changes nothing about the rock.')).toBeTruthy()
  })

  it('says when there is no such equipment, including an unknown kind', () => {
    setup('/mining/drill/7')
    expect(screen.getByText('No such equipment')).toBeTruthy()
  })
})

describe('when the data fails', () => {
  it('shows an error with a retry', () => {
    state.mining = { data: null, error: 'boom' }
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    setup('/mining/element/10')
    expect(screen.getByText("The mining guide didn't load")).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(refetch).toHaveBeenCalled()
    err.mockRestore()
  })

  it('shows loading while it loads', () => {
    state.mining = { data: null, loading: true }
    setup('/mining/location/2')
    expect(screen.getByText('Loading mining data')).toBeTruthy()
  })
})
