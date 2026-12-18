import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import BlueprintDetail from './Crafting/BlueprintDetail'

// A blueprint on DetailLayout (UX overhaul plan 24): what it makes and what
// it needs on one view, each material linked to where it is mined.

const RIFLE = {
  id: 11, uuid: 'u-rifle', type: 'weapons', sub_type: 'rifle', tag: 'BP_CRAFT_behr_rifle_01', name: 'P4-AR Rifle',
  craft_time_seconds: 270, is_default: 0,
  render: { hash: 'r1', width: 2048, height: 1400, view: 'iso' }, render_variants_kind: 'fps_weapon', render_item_key: 'behr_rifle', render_variant: '',
  base_stats: { item_name: 'P4-AR Rifle', damage: 72.99, dps: 304.12, rounds_per_minute: 250, effective_range: 50, ammo_capacity: 30 },
  slots: [
    { name: 'Barrel', resource_name: 'Iron', quantity: 0.07, min_quality: 0, slot_type: 'resource', modifiers: [{ key: 'weapon_firerate', name: 'Fire Rate', modifier_at_end: 1.2 }] },
    { name: 'Stock', resource_name: 'Tin', quantity: 1.5, min_quality: 500, slot_type: 'resource', modifiers: [] },
  ],
  acquisition: [{ generator_key: 'headhunters', display_name: 'Headhunters', mission_type: 'Bounty' }],
}
const DEFAULT = { id: 12, type: 'armour', sub_type: 'combat', name: 'Starter Core', is_default: 1, base_stats: null, slots: [], acquisition: [], render: null }
const LOCKED = { id: 13, type: 'ammo', name: 'Odd Magazine', is_default: 0, base_stats: null, slots: [], acquisition: [], render: null }

const RESOURCE_LOCATIONS = {
  Iron: [
    { location: 'HPP_Stanton2b', system: 'Stanton', rock_tier: 'Common', quality: { min_quality: 0, max_quality: 600, mean: 300, stddev: 100 } },
    { location: 'Pyro 5c', system: 'Pyro', rock_tier: 'Uncommon', quality: { min_quality: 501, max_quality: 1000, mean: 700, stddev: 150 } },
  ],
  Tin: [{ location: 'Pyro 5c', system: 'Pyro', rock_tier: 'Rare', quality: null }],
}
const MINING = {
  elements: [{ id: 2301, class_name: 'iron_ore' }, { id: 2340, class_name: 'tin_ore' }],
  locations: [{ id: 51, name: 'HPP_Stanton2b' }, { id: 52, name: 'Pyro 5c' }],
}

const { state } = vi.hoisted(() => ({ state: { crafting: null, mining: null } }))
const refetch = vi.fn()
const ready = (data) => ({ data, loading: false, error: null, refetch })

vi.mock('../hooks/useAPI', () => ({
  useCrafting: () => state.crafting,
  useMining: () => state.mining,
}))
vi.mock('./Crafting/QualitySim', () => ({
  default: ({ blueprint, initialBuildId }) => <p>Quality sim for {blueprint.name}, build {String(initialBuildId)}</p>,
}))
vi.mock('../hooks/useRenderVariants', () => ({
  useRenderVariants: () => ({
    variants: [{ variant: '', view: 'iso', hash: 'r1', width: 2048, height: 1400, name: null }],
    loading: false,
    error: null,
  }),
}))

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}

function page(path = '/crafting/11') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/crafting/:id" element={<><BlueprintDetail /><Where /></>} />
      </Routes>
    </MemoryRouter>,
  )
}

const where = () => screen.getByTestId('where').textContent
const rows = (name) => within(screen.getByRole('list', { name })).getAllByRole('listitem')

beforeEach(() => {
  state.crafting = ready({ blueprints: [RIFLE, DEFAULT, LOCKED], resource_locations: RESOURCE_LOCATIONS })
  state.mining = ready(MINING)
  refetch.mockClear()
})

describe('Blueprint detail: what it makes', () => {
  it('has a breadcrumb back to its category, the name and what it is', () => {
    page()
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Crafting' })).toHaveAttribute('href', '/crafting')
    expect(within(crumbs).getByRole('link', { name: 'FPS weapons' })).toHaveAttribute('href', '/crafting?type=fps_weapon')
    expect(screen.getByRole('heading', { level: 1, name: 'P4-AR Rifle' })).toBeInTheDocument()
    expect(screen.getByText('Rifle, 2 materials')).toBeInTheDocument()
  })

  it('shows the render large and opens the large view', async () => {
    const user = userEvent.setup()
    page()
    expect(screen.getByRole('img', { name: 'P4-AR Rifle' })).toHaveAttribute('src', 'https://renders.scbridge.app/r1/2048.webp')
    await user.click(screen.getByRole('button', { name: 'Open large view' }))
    expect(screen.getByRole('dialog', { name: /P4-AR Rifle renders/ })).toBeInTheDocument()
  })

  it('gives the key numbers from base to best quality, and says what the range means', () => {
    page()
    const summary = screen.getByRole('region', { name: 'Blueprint summary' })
    expect(within(summary).getAllByRole('definition').map((d) => d.textContent)).toEqual(['304.1–365', '250–300', '50 m', '4 min 30 s'])
    expect(within(summary).getByText('A range runs from the base item to the best quality you can craft.')).toBeInTheDocument()
  })
})

describe('Blueprint detail: what it needs', () => {
  it('lists each material with its amount, linked to its mining page', () => {
    page()
    const items = rows('Materials')
    expect(items.map((li) => li.textContent)).toEqual([
      'IronBarrel. Affects fire rate7 cSCU',
      'TinStock. Quality 500 or better1.5 SCU',
    ])
    expect(within(items[0]).getByRole('link')).toHaveAttribute('href', '/mining/element/2301')
  })

  it('lists where to mine each material, linked to the place', () => {
    page()
    const iron = rows('Places to mine Iron')
    expect(iron.map((li) => within(li).getByRole('link').getAttribute('href'))).toEqual(['/mining/location/52', '/mining/location/51'])
    expect(iron[1]).toHaveTextContent('Daymar')
  })

  it('names the places that have more than one of the materials', () => {
    page()
    const shared = rows('Places with several materials')
    expect(shared).toHaveLength(1)
    expect(shared[0]).toHaveTextContent('Pyro 5c')
    expect(shared[0]).toHaveTextContent('Iron and Tin')
    expect(shared[0]).toHaveTextContent('2 of 2')
  })

  it('still lists the materials, without links, when the mining data does not load', () => {
    state.mining = { data: null, loading: false, error: 'boom', refetch }
    page()
    expect(rows('Materials')).toHaveLength(2)
    expect(within(screen.getByRole('list', { name: 'Materials' })).queryByRole('link')).not.toBeInTheDocument()
  })
})

describe('Blueprint detail: how to get it', () => {
  it('links the missions that award it', () => {
    page()
    const link = within(screen.getByRole('list', { name: 'Missions' })).getByRole('link')
    expect(link).toHaveAttribute('href', '/missions/headhunters')
    expect(link).toHaveTextContent('Headhunters')
    expect(link).toHaveTextContent('Bounty')
  })

  it('says when a blueprint is known from the start', () => {
    page('/crafting/12')
    expect(screen.getByText('Known from the start: no blueprint needed.')).toBeInTheDocument()
  })

  it('says when the game gives no way to get it yet', () => {
    page('/crafting/13')
    expect(screen.getByText('Not obtainable yet: the game gives no source for this blueprint.')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/undefined|NaN/)
  })
})

describe('Blueprint detail: quality sim', () => {
  it('opens the quality sim from the address, with a saved build', () => {
    page('/crafting/11?tab=quality&build=9')
    expect(screen.getByRole('tab', { name: 'Quality sim' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Quality sim for P4-AR Rifle, build 9')).toBeInTheDocument()
  })

  it('switches between materials and the quality sim', async () => {
    const user = userEvent.setup()
    page()
    expect(screen.getByRole('tab', { name: 'Materials' })).toHaveAttribute('aria-selected', 'true')
    await user.click(screen.getByRole('tab', { name: 'Quality sim' }))
    expect(where()).toBe('/crafting/11?tab=quality')
    await user.click(screen.getByRole('tab', { name: 'Materials' }))
    expect(where()).toBe('/crafting/11')
  })
})

describe('Blueprint detail: states', () => {
  it('shows a loading state', () => {
    state.crafting = { data: null, loading: true, error: null, refetch }
    page()
    expect(screen.getByRole('status')).toHaveTextContent('Loading blueprint')
  })

  it('shows an error with a retry', async () => {
    const user = userEvent.setup()
    state.crafting = { data: null, loading: false, error: 'boom', refetch }
    page()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalled()
  })

  it('says when there is no such blueprint, with a way back', () => {
    page('/crafting/999')
    expect(screen.getByRole('heading', { name: 'Blueprint not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All blueprints' })).toHaveAttribute('href', '/crafting')
  })
})
