// /careers on the Showroom kit (UX overhaul plan 38). Replaces the old
// expandable cards (no tests existed for them). A player picks a career or a
// role and sees its ships as tiles, each linking to the ship's page.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { groupRows, findGroup, shipTiles } from './careersList'

const ship = (id, name, extra = {}) => ({
  id, name, slug: name.toLowerCase().replace(/\s+/g, '-'),
  image_url: `https://img.example/${id}.png`, manufacturer_name: 'Aegis Dynamics',
  size_label: 'small', classification: 'Light Fighter', ...extra,
})
const GLADIUS = ship(1, 'Aegis Gladius')
const AVENGER = ship(2, 'Aegis Avenger Titan', { classification: 'Starter', size_label: 'small' })
const CARRACK = ship(3, 'Anvil Carrack', { manufacturer_name: 'Anvil Aerospace', classification: 'Expedition', size_label: 'large' })
const MAKO = ship(4, 'MISC Reliant Mako', { manufacturer_name: 'MISC' })

const DATA = {
  careers: [
    { id: 551, name: 'All', slug: 'all', vehicle_count: 0, vehicles: [] },
    { id: 552, name: 'Combat', slug: 'combat', vehicle_count: 2, vehicles: [GLADIUS, AVENGER] },
    { id: 555, name: 'Exploration', slug: 'exploration', vehicle_count: 1, vehicles: [CARRACK] },
    { id: 559, name: 'Placeholder', slug: 'placeholder', vehicle_count: 0, vehicles: [] },
    { id: 560, name: 'Industrial', slug: 'industrial', vehicle_count: 1, vehicles: [MAKO] },
  ],
  roles: [
    { id: 2783, name: 'Medium Fighter', slug: 'mediumfighter', vehicle_count: 1, vehicles: [GLADIUS] },
    { id: 2754, name: 'Construction', slug: 'construction', vehicle_count: 0, vehicles: [] },
    { id: 2792, name: 'Placeholder', slug: 'placeholder', vehicle_count: 1, vehicles: [MAKO] },
    { id: 2759, name: 'Expedition', slug: 'expedition', vehicle_count: 1, vehicles: [CARRACK] },
  ],
}

const state = {}
const refetch = vi.fn()
vi.mock('../../hooks/useAPI', () => ({
  useAPI: () => ({ data: null, loading: false, error: null, refetch, ...state.careers }),
}))

import Careers from './index'

function Where() {
  const loc = useLocation()
  return <p data-testid="where">{loc.pathname}{loc.search}</p>
}
function setup(url = '/careers') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/careers" element={<Careers />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('where').textContent
const listNames = (label) => within(screen.getByRole('list', { name: label }))
  .getAllByRole('link').map((a) => a.textContent)

beforeEach(() => {
  state.careers = { data: DATA }
  refetch.mockClear()
  window.scrollTo = vi.fn()
})

describe('careersList', () => {
  it('lists only careers and roles that have ships, leaving out Placeholder, by name', () => {
    expect(groupRows(DATA, 'careers', '').map((r) => r.name)).toEqual(['Combat', 'Exploration', 'Industrial'])
    expect(groupRows(DATA, 'roles', '').map((r) => r.name)).toEqual(['Expedition', 'Medium Fighter'])
  })

  it('links a career by ?career and a role by ?tab=roles&role, with the ship count', () => {
    const [combat] = groupRows(DATA, 'careers', '')
    expect(combat.item).toMatchObject({ label: 'Combat', to: '/careers?career=combat', value: '2 ships' })
    const [expedition] = groupRows(DATA, 'roles', '')
    expect(expedition.item).toMatchObject({ to: '/careers?tab=roles&role=expedition', value: '1 ship' })
  })

  it('finds a career by a ship in it and says which ship', () => {
    const rows = groupRows(DATA, 'careers', 'carrack')
    expect(rows.map((r) => r.name)).toEqual(['Exploration'])
    expect(rows[0].item.detail).toBe('Has the Anvil Carrack')
  })

  it('carries the search into the link when a ship matched, not when the name did', () => {
    expect(groupRows(DATA, 'careers', 'Carrack')[0].item.to).toBe('/careers?career=exploration&search=Carrack')
    expect(groupRows(DATA, 'careers', 'expl')[0].item.to).toBe('/careers?career=exploration')
  })

  it('finds a hidden group as no group', () => {
    expect(findGroup(DATA, 'careers', 'combat').name).toBe('Combat')
    expect(findGroup(DATA, 'careers', 'placeholder')).toBeNull()
    expect(findGroup(DATA, 'roles', 'construction')).toBeNull()
    expect(findGroup(DATA, 'roles', 'nope')).toBeNull()
  })

  it('makes a tile per ship by name, linking to its page, with its role and size in words', () => {
    const tiles = shipTiles(findGroup(DATA, 'careers', 'combat'), '')
    expect(tiles.map((t) => t.name)).toEqual(['Aegis Avenger Titan', 'Aegis Gladius'])
    expect(tiles[1]).toMatchObject({
      to: '/ships/aegis-gladius', src: 'https://img.example/1.png', maker: 'Aegis Dynamics', note: 'Light Fighter, small',
    })
  })

  it('leaves out a ship with no page and logs it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const group = { name: 'Combat', vehicles: [GLADIUS, { id: 9, name: 'Ghost', slug: null }] }
    expect(shipTiles(group, '').map((t) => t.name)).toEqual(['Aegis Gladius'])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('says only the size when a ship has no role, and nothing when it has neither', () => {
    const group = { name: 'X', vehicles: [ship(5, 'A', { classification: null, size_label: 'snub' }), ship(6, 'B', { classification: null, size_label: null })] }
    expect(shipTiles(group, '').map((t) => t.note)).toEqual(['Snub', undefined])
  })
})

describe('Careers', () => {
  it('shows loading while the data loads', () => {
    state.careers = { data: null, loading: true }
    setup()
    expect(screen.getByText('Loading careers')).toBeInTheDocument()
  })

  it('shows an error with a retry, not a blank page', () => {
    state.careers = { data: null, error: 'boom' }
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    setup()
    expect(screen.getByText("Careers didn't load")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(refetch).toHaveBeenCalled()
    err.mockRestore()
  })

  it('lists careers by default, each linking to its ships', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Careers and roles' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Careers', selected: true })).toBeInTheDocument()
    expect(listNames('Careers')).toEqual([expect.stringContaining('Combat'), expect.stringContaining('Exploration'), expect.stringContaining('Industrial')])
    expect(screen.getByText('3 careers')).toBeInTheDocument()
  })

  it('opens the roles tab from ?tab=roles, and a tab switch keeps only the search', () => {
    setup('/careers?search=a&page=2')
    fireEvent.click(screen.getByRole('tab', { name: 'Roles' }))
    expect(where()).toBe('/careers?tab=roles&search=a')
    expect(screen.getByRole('list', { name: 'Roles' })).toBeInTheDocument()
  })

  it('searches by name in the address', () => {
    setup()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search careers and ships' }), { target: { value: 'expl' } })
    expect(where()).toBe('/careers?search=expl')
    expect(listNames('Careers')).toEqual([expect.stringContaining('Exploration')])
  })

  it('says so when nothing matches and offers to clear the search', () => {
    setup('/careers?search=zzz')
    expect(screen.getByText('No career matches')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(where()).toBe('/careers')
  })

  it('shows a career as ship tiles, each linking to its ship page', () => {
    setup('/careers?career=combat')
    expect(screen.getByRole('heading', { level: 1, name: 'Combat' })).toBeInTheDocument()
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Careers and roles' })).toHaveAttribute('href', '/careers')
    const tiles = within(screen.getByRole('list', { name: 'Ships for Combat' })).getAllByRole('link')
    expect(tiles.map((a) => a.getAttribute('href'))).toEqual(['/ships/aegis-avenger-titan', '/ships/aegis-gladius'])
    expect(tiles[1]).toHaveTextContent('Light Fighter, small')
    expect(screen.getByText('2 ships')).toBeInTheDocument()
  })

  it('shows a role with a breadcrumb back to the roles tab', () => {
    setup('/careers?tab=roles&role=expedition')
    expect(screen.getByRole('heading', { level: 1, name: 'Expedition' })).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', { name: 'Careers and roles' }))
      .toHaveAttribute('href', '/careers?tab=roles')
    expect(within(screen.getByRole('list', { name: 'Ships for Expedition' })).getByRole('link')).toHaveAttribute('href', '/ships/anvil-carrack')
  })

  it('opens a role from ?role alone', () => {
    setup('/careers?role=mediumfighter')
    expect(screen.getByRole('heading', { level: 1, name: 'Medium Fighter' })).toBeInTheDocument()
  })

  it('searches the ships of the chosen career', () => {
    setup('/careers?career=combat&search=glad')
    const tiles = within(screen.getByRole('list', { name: 'Ships for Combat' })).getAllByRole('link')
    expect(tiles).toHaveLength(1)
    expect(screen.getByText('1 of 2 ships')).toBeInTheDocument()
  })

  it('pages a long career 48 ships at a time', () => {
    const many = Array.from({ length: 50 }, (_, i) => ship(100 + i, `Ship ${String(i).padStart(2, '0')}`))
    state.careers = { data: { careers: [{ id: 1, name: 'Combat', slug: 'combat', vehicles: many }], roles: [] } }
    setup('/careers?career=combat')
    expect(within(screen.getByRole('list', { name: 'Ships for Combat' })).getAllByRole('link')).toHaveLength(48)
    fireEvent.click(screen.getByRole('button', { name: /next/i }))
    expect(where()).toBe('/careers?career=combat&page=2')
    expect(within(screen.getByRole('list', { name: 'Ships for Combat' })).getAllByRole('link')).toHaveLength(2)
  })

  it('says so for a career that does not exist, with a way back', () => {
    setup('/careers?career=placeholder')
    expect(screen.getByText('No such career')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See every career' })).toHaveAttribute('href', '/careers')
  })

  it('has no missions links', () => {
    setup()
    expect(screen.queryByRole('link', { name: /missions/i })).not.toBeInTheDocument()
  })
})
