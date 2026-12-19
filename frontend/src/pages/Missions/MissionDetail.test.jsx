// /missions/:key on the Showroom kit (UX overhaul plan 32). The old page had
// no tests of its own.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

const MISSION = {
  generator: {
    key: 'hockrowagency_facilitydelve', display_name: 'Hockrow Agency', faction_name: '', faction_slug: 'hockrowagency',
    guild: 'mercenary_guild', mission_type: 'Elimination', description: 'An investigation firm.', focus: 'Investigation',
    headquarters: null, leadership: 'Paul McWaters', is_lawful: 1, allies_json: null, enemies_json: null,
  },
  systems: ['Stanton', 'Nyx'],
  tiers: [
    { difficulty: 'Easy', min_rank: 0, rep_reward: 100 },
    { difficulty: 'Hard', min_rank: 3, rep_reward: 400 },
  ],
  all_blueprints: [
    { id: 54300, name: 'Fresnel "Molten" Energy LMG', type: 'weapons', render: null },
    { id: 60001, name: 'Arden-SL Core', type: 'armour', render: null },
  ],
}

const state = {}
const refetch = vi.fn()
vi.mock('../../hooks/useAPI', () => ({
  useMissionDetail: () => ({ data: null, loading: false, error: null, refetch, ...state.mission }),
}))

import MissionDetail from './MissionDetail'

function setup(url = '/missions/hockrowagency_facilitydelve') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/missions/:key" element={<MissionDetail />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  state.mission = { data: MISSION }
  refetch.mockClear()
})

describe('mission page', () => {
  it('names the mission type, with its faction one click away', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Elimination' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Hockrow Agency' })[0]).toHaveAttribute('href', '/missions/faction/hockrowagency')
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/undefined|NaN|null/)
  })

  it('shows each difficulty with the rank it needs and the reputation it earns', () => {
    setup()
    const tiers = screen.getByRole('list', { name: 'Difficulties' })
    expect(within(tiers).getByText('Hard')).toBeInTheDocument()
    expect(within(tiers).getByText('Sr. Contractor')).toBeInTheDocument()
    expect(within(tiers).getByText('Earns 400 reputation')).toBeInTheDocument()
  })

  it('links its reward blueprints and the places it sends players', () => {
    setup()
    expect(screen.getByRole('link', { name: /Fresnel "Molten" Energy LMG/ })).toHaveAttribute('href', '/crafting/54300')
    expect(screen.getByRole('link', { name: /Arden-SL Core/ })).toHaveAttribute('href', '/crafting/60001')
    expect(screen.getByRole('link', { name: /Bunkers/ })).toHaveAttribute('href', '/poi/UGFs')
  })

  it('counts the blueprints the game names only by code instead of showing the code', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    state.mission = { data: { ...MISSION, all_blueprints: [...MISSION.all_blueprints, { id: 9, name: 'gmni_smg_ballistic_01_mag', type: 'ammo', render: null }] } }
    setup()
    expect(screen.queryByText('gmni_smg_ballistic_01_mag')).not.toBeInTheDocument()
    expect(screen.getByText('1 ammo blueprint the game data names only by code, so it is not shown.')).toBeInTheDocument()
  })

  it('says so when there is no such mission', () => {
    state.mission = { data: null, error: 'Not found', errorStatus: 404 }
    setup('/missions/nope')
    expect(screen.getByText('No such mission')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See every mission' })).toHaveAttribute('href', '/missions')
  })

  it('offers a retry when it fails to load', () => {
    state.mission = { data: null, error: 'boom' }
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalled()
  })

  it('shows a loading state', () => {
    state.mission = { data: null, loading: true }
    setup()
    expect(screen.getByRole('status')).toBeInTheDocument()
  })
})
