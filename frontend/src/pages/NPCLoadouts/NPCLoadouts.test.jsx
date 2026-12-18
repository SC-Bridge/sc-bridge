// /npc-loadouts on the Showroom kit (UX overhaul plan 28). Replaces the old
// render test, which drove the item tree and its large render view.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

const FACTIONS = [
  { id: 1, code: 'advocacy', name: 'Advocacy', loadout_count: 2, item_count: 7 },
  { id: 2, code: 'ninetails', name: 'Nine Tails', loadout_count: 120, item_count: 900 },
]
const LOADOUTS = {
  faction: { id: 1, code: 'advocacy', name: 'Advocacy' },
  loadouts: [
    {
      id: 10, loadout_name: 'AdvocacyAgent_01', category: 'unknown',
      items: [
        { id: 1, item_name: 'cds_helmet', slot: 'Armor_Helmet', resolved_name: 'Paladin Helmet', loot_uuid: 'helm' },
        { id: 2, item_name: 'basl_undersuit_01_01_01', slot: 'Armor_Undersuit', resolved_name: 'basl undersuit 01 01 01' },
        { id: 3, item_name: 'm_body_01', tag: 'Char_Body', slot: 'Body', resolved_name: 'Body' },
      ],
    },
    { id: 11, loadout_name: 'AdvocacyAgent_02', category: 'armor', items: [{ id: 4, item_name: 'behr_rifle', slot: 'wep_stocked_2', resolved_name: 'P4-AR Rifle', loot_uuid: 'rifle' }] },
  ],
  totalLoadouts: 2, totalPages: 3, page: 1,
}

const state = { factions: null, loadouts: null }
const factionsRefetch = vi.fn()
const loadoutsRefetch = vi.fn()
const factionHook = vi.fn()

vi.mock('../../hooks/useAPI', () => ({
  useNPCLoadouts: () => ({ data: null, loading: false, error: null, refetch: factionsRefetch, ...state.factions }),
  useNPCFactionLoadouts: (code, page) => {
    factionHook(code, page)
    return { data: null, loading: false, error: null, refetch: loadoutsRefetch, ...state.loadouts }
  },
}))

import NPCLoadouts from './index'

function Where() {
  const loc = useLocation()
  return <p data-testid="where">{loc.pathname}{loc.search}</p>
}

function setup(path = '/npc-loadouts') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/npc-loadouts" element={<NPCLoadouts />} />
        <Route path="*" element={null} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  state.factions = { data: FACTIONS }
  state.loadouts = { data: LOADOUTS }
  factionHook.mockClear()
})

describe('faction list', () => {
  it('lists the factions with their counts, each opening its loadouts', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'NPC loadouts' })).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Factions' })
    expect(within(list).getByText('120 loadouts, 900 items')).toBeInTheDocument()
    fireEvent.click(within(list).getByRole('link', { name: /Nine Tails/ }))
    expect(screen.getByTestId('where')).toHaveTextContent('/npc-loadouts?faction=ninetails')
  })

  it('filters the factions by name', () => {
    setup()
    fireEvent.change(screen.getByLabelText('Filter factions'), { target: { value: 'nine' } })
    const list = screen.getByRole('list', { name: 'Factions' })
    expect(within(list).queryByText('Advocacy')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Filter factions'), { target: { value: 'zzz' } })
    expect(screen.getByRole('heading', { name: 'No faction matches' })).toBeInTheDocument()
  })

  it('shows loading, then an error with a retry', () => {
    state.factions = { loading: true }
    const { unmount } = render(<MemoryRouter initialEntries={['/npc-loadouts']}><NPCLoadouts /></MemoryRouter>)
    expect(screen.getByRole('status')).toHaveTextContent(/Loading factions/)
    unmount()
    state.factions = { error: 'boom' }
    setup()
    expect(screen.getByRole('alert')).toHaveTextContent("The faction list didn't load")
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(factionsRefetch).toHaveBeenCalled()
  })
})

describe('one faction', () => {
  it('names the faction and lists its loadouts, closed', () => {
    setup('/npc-loadouts?faction=advocacy')
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toHaveTextContent('NPC loadouts')
    expect(screen.getByRole('heading', { level: 1, name: 'Advocacy' })).toBeInTheDocument()
    expect(screen.getByText('2 loadouts')).toBeInTheDocument()
    expect(screen.getByText('Advocacy Agent #01')).toBeInTheDocument()
    expect(screen.getByText('2 items')).toBeInTheDocument() // body parts are not counted
    expect(screen.getByText('1 item, armoured')).toBeInTheDocument()
    expect(screen.queryByText('Paladin Helmet')).not.toBeInTheDocument()
  })

  it('opens the loadout named in the address, with each item linking to its page', () => {
    setup('/npc-loadouts?faction=advocacy&loadout=advocacyagent_01')
    const gear = screen.getByRole('list', { name: 'What Advocacy Agent #01 carries' })
    expect(within(gear).getByRole('link', { name: /Paladin Helmet/ })).toHaveAttribute('href', '/loot/helm/detail')
    expect(gear).toHaveTextContent('Helmet')
    // no item page for this one: plain text, not a link
    expect(within(gear).getByText('Basl Undersuit').closest('a')).toBeNull()
    expect(gear).not.toHaveTextContent('Body')
  })

  it('pages through the loadouts, keeping the page in the address', () => {
    setup('/npc-loadouts?faction=advocacy')
    expect(factionHook).toHaveBeenLastCalledWith('advocacy', 1)
    fireEvent.click(screen.getAllByRole('button', { name: 'Next page' })[0])
    expect(screen.getByTestId('where')).toHaveTextContent('page=2')
    expect(factionHook).toHaveBeenLastCalledWith('advocacy', 2)
  })

  it('goes back to the faction list from the breadcrumb', () => {
    setup('/npc-loadouts?faction=advocacy&page=2')
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', { name: 'NPC loadouts' }))
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/npc-loadouts$/)
  })

  it('shows an error with a retry when the loadouts fail', () => {
    state.loadouts = { error: 'boom' }
    setup('/npc-loadouts?faction=advocacy')
    expect(screen.getByRole('alert')).toHaveTextContent("Advocacy's loadouts didn't load")
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(loadoutsRefetch).toHaveBeenCalled()
  })

  it('says so when a faction has no loadouts', () => {
    state.loadouts = { data: { ...LOADOUTS, loadouts: [], totalLoadouts: 0, totalPages: 0 } }
    setup('/npc-loadouts?faction=advocacy')
    expect(screen.getByRole('heading', { name: 'No loadouts for this faction' })).toBeInTheDocument()
  })
})
