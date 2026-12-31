import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import FleetTable from './index'
import FleetSignedOut from './FleetSignedOut'
import { setValueMode } from '../../hooks/useValueMode'

const api = vi.hoisted(() => ({ fleet: [], loaners: [], loading: false, error: null, refetch: vi.fn(), sync: null }))

vi.mock('../../hooks/useAPI', () => ({
  useFleet: () => ({ data: api.fleet, loading: api.loading, error: api.error, refetch: api.refetch }),
  useFleetLoaners: () => ({ data: api.loaners }),
  useUserOrgs: () => ({ data: { orgs: [] } }),
  useStatus: () => ({ data: { features: {} } }),
  useRsiAccounts: () => ({ data: null }),
  useUserSyncStatus: () => ({ data: api.sync, loading: false, error: null }),
  useShips: () => ({ data: [] }),
  updateShipVisibility: vi.fn(),
  bulkSetVisibility: vi.fn(),
  deleteIngameShip: vi.fn(),
  clearIngameShips: vi.fn(),
  setVehicleTags: vi.fn(),
  addIngameShip: vi.fn(),
}))
vi.mock('../../components/ShareFleetBanner', () => ({ default: () => null }))

const side = { hash: 'abc', width: 2048, height: 512, view: 'side' }
const carrack = {
  id: 1, vehicle_name: 'Carrack', vehicle_slug: 'carrack', production_status: 'flight_ready', size_label: 'large',
  length: 126, side_render: side, pledge_id: '10', pledge_name: 'Standalone Ship - Carrack', current_value_cents: 60000,
  pledge_is_reclaimable: 0, tags: [], is_lifetime: 1,
}
const arrow = {
  id: 2, vehicle_name: 'Arrow', vehicle_slug: 'arrow', production_status: 'flight_ready', size_label: 'small',
  length: 16, side_render: side, tags: ['racing'], custom_name: 'Dart',
}

let location
function Where() { location = useLocation(); return null }

function renderAt(search = '') {
  return render(
    <MemoryRouter initialEntries={[`/fleet${search}`]}>
      <FleetTable />
      <Where />
    </MemoryRouter>,
  )
}

describe('Fleet page', () => {
  beforeEach(() => {
    localStorage.clear()
    setValueMode('pledge')
    Object.assign(api, { fleet: [carrack, arrow], loaners: [], loading: false, error: null, refetch: vi.fn(), sync: null })
  })

  it('lines ships up: every row has the same facts in the same places, a missing one saying so', () => {
    renderAt()
    const list = screen.getByRole('list', { name: 'Your ships' })
    const rows = within(list).getAllByRole('heading', { level: 3 }).map((h) => h.closest('li'))
    const labels = rows.map((li) => [...li.querySelectorAll('dl dt')].map((dt) => dt.textContent))
    expect(labels[0]).toEqual(['Size', 'Role', 'Value', 'Store price', 'Status', 'Insurance'])
    expect(labels[1]).toEqual(labels[0])
    const arrowRow = rows.find((li) => within(li).queryByRole('link', { name: 'Arrow' }))
    expect(within(arrowRow).getAllByText('Not known').length).toBeGreaterThan(0)
  })

  it('opens as the list, each ship linking to its page', () => {
    renderAt()
    expect(screen.getByRole('heading', { level: 1, name: 'Fleet' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'List' })).toHaveAttribute('aria-checked', 'true')
    const list = screen.getByRole('list', { name: 'Your ships' })
    expect(within(list).getByRole('link', { name: 'Carrack' })).toHaveAttribute('href', '/ships/carrack')
    expect(within(list).getByText('Named Dart')).toBeInTheDocument()
    expect(within(list).getByText('Lifetime')).toBeInTheDocument()
  })

  it('switches to the line-up and keeps the choice', () => {
    renderAt()
    fireEvent.click(screen.getByRole('radio', { name: 'Line-up' }))
    expect(localStorage.getItem('fleetView')).toBe('lineup')
    expect(location.search).toContain('view=lineup')
    const lineup = screen.getByRole('group', { name: 'Your fleet to scale' })
    const carrackLink = within(lineup).getByRole('img', { name: 'Carrack' }).closest('a')
    expect(carrackLink).toHaveAttribute('href', '/ships/carrack')
    expect(screen.queryByRole('list', { name: 'Your ships' })).toBeNull()
  })

  it('opens the stored view, unless the address names one', () => {
    localStorage.setItem('fleetView', 'lineup')
    const { unmount } = renderAt()
    expect(screen.getByRole('group', { name: 'Your fleet to scale' })).toBeInTheDocument()
    unmount()
    renderAt('?view=list')
    expect(screen.getByRole('list', { name: 'Your ships' })).toBeInTheDocument()
  })

  it('shows an error with a retry when the fleet fails to load', () => {
    api.error = 'Network down'
    api.fleet = null
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderAt()
    expect(screen.getByText("Your fleet didn't load")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(api.refetch).toHaveBeenCalled()
    errors.mockRestore()
  })

  it('an empty fleet points to sync', () => {
    api.fleet = []
    renderAt()
    expect(screen.getByText('Your fleet is empty')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sync your hangar' })).toHaveAttribute('href', '/sync-import')
  })

  it('a search with no match says so and clears', () => {
    renderAt('?filter=zzz')
    expect(screen.getByText('No ship matches')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(location.search).not.toContain('filter')
    expect(screen.getByRole('link', { name: 'Arrow' })).toBeInTheDocument()
  })

  it('a tag on a ship shows only the ships with that tag', () => {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Show ships tagged racing' }))
    expect(location.search).toContain('tag=racing')
    expect(screen.queryByRole('link', { name: 'Carrack' })).toBeNull()
  })

  it('in melt mode a ship that cannot be melted says so', () => {
    renderAt()
    fireEvent.click(screen.getByRole('radio', { name: 'Melt' }))
    expect(screen.getAllByText('Not meltable').length).toBeGreaterThan(0)
  })

  it('keeps warning when the hangar sync is old', () => {
    api.sync = { last_synced: '2020-01-01 00:00:00', accounts: [] }
    renderAt()
    expect(screen.getByRole('alert')).toHaveTextContent(/last synced/)
    expect(screen.getByRole('link', { name: 'Sync now' })).toHaveAttribute('href', '/sync-import')
  })
})

describe('Fleet signed out', () => {
  it('explains the page and offers sign in, with no list', () => {
    render(<MemoryRouter><FleetSignedOut /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1, name: 'Fleet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/register')
    expect(screen.queryByRole('list', { name: 'Your ships' })).toBeNull()
  })
})

describe('Fleet page frame', () => {
  it('renders /fleet on the Showroom background, not the old navy one', async () => {
    const { PageFrame } = await import('../../shell/AppShell')
    render(<MemoryRouter initialEntries={['/fleet']}><PageFrame><p>Fleet frame</p></PageFrame></MemoryRouter>)
    expect(screen.getByText('Fleet frame').closest('.legacy-page')).toBeNull()
  })
})
