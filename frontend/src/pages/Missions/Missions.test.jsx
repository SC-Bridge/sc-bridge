// /missions on the Showroom kit (UX overhaul plan 31). The old page had no
// tests of its own.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

const MISSIONS = {
  missions: [
    { id: 1, title: 'Get the goods', category: 'mercenary', giver_name: 'ruto', reward_amount: 110000, reward_currency: 'aUEC', is_lawful: 0, min_reputation: 3, location_ref: 'stanton1', time_limit_minutes: 60, max_players: 1, description: 'Bring it back.' },
    { id: 2, title: 'Cargo run', category: 'hauling_planetary', giver_name: 'missiongiver_redwindlinehaul', reward_amount: 12000, reward_currency: 'aUEC', is_lawful: 1, min_reputation: 0 },
    { id: 3, title: 'Wildlife Control: {Creature}', category: 'mercenary', giver_name: 'vaughn', reward_amount: 5000, reward_currency: 'aUEC', is_lawful: 1, is_template: 1 },
  ],
  prerequisites: { 1: [{ title: 'Meet Ruto' }] },
  rep_requirements: {},
  rep_changes: { 1: [{ scope_slug: 'affinity', event: 'fail', size_code: 'XXS', direction: 'negative', rep_amount: -250 }] },
}
const CONTRACTS = [
  { id: 7, title: 'Deliver a Polaris', category: 'Vehicle Delivery', giver_slug: 'wikelo', reward_amount: 0, reward_text: 'Polaris', reward_vehicle_slug: 'polaris' },
]
const GIVERS = [
  { display_name: 'Ruto', faction_slug: 'ruto', focus: 'Smuggling', mission_type: 'Mercenary', systems: ['Stanton'], blueprint_count: 0, faction_name: 'Ruto', description: 'A crime lord' },
  { display_name: 'Headhunters', faction_slug: 'headhunters', mission_type: 'Bounty', systems: ['Pyro'], blueprint_count: 4 },
]

const state = {}
const refetch = { missions: vi.fn(), contracts: vi.fn(), givers: vi.fn() }
const empty = { data: null, loading: false, error: null }

vi.mock('../../hooks/useAPI', () => ({
  useContracts: () => ({ ...empty, refetch: refetch.contracts, ...state.contracts }),
  useMissionGivers: () => ({ ...empty, refetch: refetch.givers, ...state.givers }),
  useAPI: (path) => (path === '/gamedata/missions' ? { ...empty, refetch: refetch.missions, ...state.missions } : { ...empty, refetch: vi.fn() }),
}))

import Missions from './index'

function Where() {
  const loc = useLocation()
  return <p data-testid="where">{loc.pathname}{loc.search}</p>
}
const where = () => decodeURIComponent(screen.getByTestId('where').textContent)

function setup(url = '/missions') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/missions" element={<><Missions /><Where /></>} />
      </Routes>
    </MemoryRouter>,
  )
}
const list = () => screen.getByRole('list', { name: 'Missions' })
// jsdom doesn't open <details> on a click; set it open as the browser would.
function openRow(row) {
  const details = row.querySelector('details')
  details.open = true
  fireEvent(details, new Event('toggle'))
}
const rowTitles = () => within(list()).getAllByRole('listitem').map((li) => li.querySelector('summary').textContent)

beforeEach(() => {
  state.missions = { data: MISSIONS }
  state.contracts = { data: CONTRACTS }
  state.givers = { data: GIVERS }
  Object.values(refetch).forEach((f) => f.mockClear())
  Element.prototype.scrollIntoView = vi.fn()
})

describe('missions list', () => {
  it('lists missions and contracts by name, templates left out, with the numbers over them', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Missions and contracts' })).toBeInTheDocument()
    expect(rowTitles().map((t) => t.split('\n')[0])).toEqual([
      expect.stringMatching(/^Cargo run/), expect.stringMatching(/^Deliver a Polaris/), expect.stringMatching(/^Get the goods/),
    ])
    expect(screen.getByText('3 missions and contracts')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/undefined|NaN|\{Creature\}/)
  })

  it('filters by faction, type and pay, kept in the address', () => {
    setup()
    fireEvent.change(screen.getByLabelText('Faction'), { target: { value: 'Ruto' } })
    expect(where()).toBe('/missions?giver=Ruto')
    expect(rowTitles()).toHaveLength(1)
    fireEvent.change(screen.getByLabelText('Faction'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Pays at least'), { target: { value: '50000' } })
    expect(where()).toBe('/missions?pay=50000')
    expect(rowTitles()[0]).toMatch(/Get the goods/)
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'Planetary hauling' } })
    expect(screen.getByText('No missions match')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(where()).toBe('/missions')
  })

  it('opens an old link with a raw type in words', () => {
    setup('/missions?view=all&cat=hauling_planetary')
    expect(screen.getByLabelText('Type')).toHaveValue('Planetary hauling')
    expect(rowTitles()).toHaveLength(1)
  })

  it('sorts by pay', () => {
    setup()
    fireEvent.change(screen.getByLabelText('Sort'), { target: { value: 'reward-desc' } })
    expect(where()).toBe('/missions?sort=reward&dir=desc')
    expect(rowTitles()[0]).toMatch(/Get the goods/)
  })

  it('opens a row to show its briefing, facts and links', () => {
    setup()
    const row = within(list()).getAllByRole('listitem')[2]
    openRow(row)
    expect(within(row).getByText('Bring it back.')).toBeInTheDocument()
    expect(within(row).getByText('60 minutes')).toBeInTheDocument()
    expect(within(row).getByText('Affinity −250')).toBeInTheDocument()
    expect(within(row).getByText('Meet Ruto')).toBeInTheDocument()
    expect(within(row).getByRole('link', { name: 'Ruto' })).toHaveAttribute('href', '/missions/faction/ruto')
    expect(within(row).getByRole('link', { name: /Affinity/ })).toHaveAttribute('href', '/missions?rep=affinity')
  })

  it('filters by a faction that has no page of its own', () => {
    setup()
    const row = within(list()).getAllByRole('listitem')[0]
    openRow(row)
    expect(within(row).getByRole('link', { name: 'Red Wind Linehaul' })).toHaveAttribute('href', '/missions?giver=Red%20Wind%20Linehaul')
  })

  it('opens and scrolls to a board mission a faction page links', () => {
    setup('/missions?highlight=m-2')
    const row = within(list()).getAllByRole('listitem')[0]
    expect(row.querySelector('summary').textContent).toMatch(/Cargo run/)
    expect(row.querySelector('details')).toHaveAttribute('open')
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
  })

  it('shows templates when the mission a link opens is one', () => {
    setup('/missions?highlight=m-3')
    const open = within(list()).getAllByRole('listitem').find((li) => li.querySelector('details').open)
    expect(open.querySelector('summary').textContent).toMatch(/Wildlife Control: \[creature\]/)
  })

  it('links a contract’s reward ship', () => {
    setup()
    const row = within(list()).getAllByRole('listitem')[1]
    openRow(row)
    expect(within(row).getByRole('link', { name: 'Polaris' })).toHaveAttribute('href', '/ships/polaris')
  })

  it('opens and scrolls to a contract an armour set links', () => {
    setup('/missions?view=all&highlight=7')
    const row = within(list()).getAllByRole('listitem')[1]
    expect(row.querySelector('details')).toHaveAttribute('open')
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
  })

  it('says which reputation a link filtered by, and clears it', () => {
    setup('/missions?rep=affinity')
    expect(screen.getByText('Showing only missions that change Affinity reputation.')).toBeInTheDocument()
    expect(within(list()).getAllByRole('listitem')[0].querySelector('summary').textContent).toMatch(/−250 Affinity/)
    fireEvent.click(screen.getByRole('button', { name: 'Show all missions' }))
    expect(where()).toBe('/missions')
  })

  it('shows templates when asked, placeholders in brackets', () => {
    setup()
    fireEvent.click(screen.getByLabelText('Show 1 template'))
    expect(where()).toBe('/missions?templates=1')
    expect(screen.getByText(/Wildlife Control: \[creature\]/)).toBeInTheDocument()
  })

  it('groups by faction when asked', () => {
    setup()
    fireEvent.click(screen.getByLabelText('Group by faction'))
    expect(where()).toBe('/missions?group=1')
    expect(screen.getByRole('heading', { level: 3, name: /Ruto/ })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Missions from Ruto' })).toBeInTheDocument()
  })

  it('keeps ?group=0, the old flat list, working', () => {
    setup('/missions?group=0')
    expect(rowTitles()).toHaveLength(3)
  })

  it('pages 50 at a time', () => {
    state.missions = { data: { ...MISSIONS, missions: Array.from({ length: 60 }, (_, i) => ({ id: 100 + i, title: `Job ${String(i).padStart(2, '0')}`, category: 'mercenary', reward_amount: i, reward_currency: 'aUEC', is_lawful: 1 })) } }
    setup()
    expect(rowTitles()).toHaveLength(50)
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(where()).toBe('/missions?page=2')
    expect(rowTitles()).toHaveLength(11)
  })

  it('shows an error with a retry when missions do not load', () => {
    state.missions = { error: 'Request failed' }
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch.missions).toHaveBeenCalled()
  })

  it('shows a loading state', () => {
    state.missions = { loading: true }
    setup()
    expect(screen.getByRole('status')).toBeInTheDocument()
  })
})

describe('factions and reputation', () => {
  it('lists factions, blueprint givers first, each linking to its page', () => {
    setup('/missions?view=factions')
    expect(screen.getByRole('tab', { name: 'Factions' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('link', { name: /Headhunters/ })).toHaveAttribute('href', '/missions/faction/headhunters')
    expect(screen.getByRole('link', { name: /Ruto/ })).toHaveAttribute('href', '/missions/faction/ruto')
    expect(screen.getByRole('heading', { name: 'With blueprint rewards' })).toBeInTheDocument()
  })

  it('switches tab in the address', () => {
    setup()
    fireEvent.click(screen.getByRole('tab', { name: 'Reputation' }))
    expect(where()).toBe('/missions?view=reputation')
    expect(screen.getByRole('link', { name: /Affinity/ })).toHaveAttribute('href', '/missions?rep=affinity')
    expect(screen.getByRole('link', { name: /Ruto/ })).toHaveAttribute('href', '/missions/faction/ruto')
  })

  it('offers a retry when factions do not load', () => {
    state.givers = { error: 'Request failed' }
    setup('/missions?view=factions')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch.givers).toHaveBeenCalled()
  })
})
