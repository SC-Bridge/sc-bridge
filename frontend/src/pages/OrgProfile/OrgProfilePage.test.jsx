import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import OrgProfile from './index'

const side = { hash: 'abc', width: 2048, height: 512, view: 'side' }

const api = vi.hoisted(() => ({
  profile: null,
  profileError: null,
  profileStatus: null,
  fleet: [],
  fleetError: null,
  members: [],
  analysis: { overview: { total_vehicles: 0 } },
  ops: false,
  refetch: vi.fn(),
}))

vi.mock('../../hooks/useAPI', () => ({
  useOrgProfile: () => ({ data: api.profile, loading: false, error: api.profileError, errorStatus: api.profileStatus, refetch: api.refetch }),
  useStatus: () => ({ data: { features: { ops: api.ops } } }),
  useOrgFleet: () => ({ data: { fleet: api.fleet }, loading: false, error: api.fleetError, refetch: api.refetch }),
  useOrgMembers: () => ({ data: { members: api.members }, loading: false, error: null, refetch: vi.fn() }),
  useOrgAnalysis: () => ({ data: api.analysis, loading: false, error: null, refetch: vi.fn() }),
}))
vi.mock('../OrgOps/index', () => ({ default: () => <p>Ops list</p> }))
vi.mock('../OrgOps/CreateOp', () => ({ default: () => <p>Create op</p> }))

const ORG = {
  name: 'Nerdz Fleet', slug: 'nerdz-fleet', callerRole: 'owner', memberCount: 3, rsi_member_count: 48,
  createdAt: '2026-03-14 08:00:00', verified_at: '2026-03-14 08:00:00', rsiSid: 'NERDZ',
  discord: 'https://discord.gg/x', rsi_charter_html: '<p>Fly safe.</p><script>alert(1)</script>',
}

const FLEET = [
  { id: 1, vehicle_name: 'Carrack', vehicle_slug: 'carrack', owner_name: 'Kestrel', org_visibility: 'org', side_render: side, length: 126, pledge_price: 600 },
  { id: 2, vehicle_name: 'Carrack', vehicle_slug: 'carrack', owner_name: 'Marlow', org_visibility: 'officers', available_for_ops: 1, side_render: side, length: 126, pledge_price: 600 },
  { id: 3, vehicle_name: 'Arrow', vehicle_slug: 'arrow', owner_name: 'Kestrel', org_visibility: 'org', pledge_price: 75 },
]

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}

const renderAt = (path) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/orgs/:slug" element={<><OrgProfile /><Where /></>} />
    </Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  api.profile = { ...ORG }
  api.profileError = null
  api.profileStatus = null
  api.fleet = FLEET
  api.fleetError = null
  api.members = []
  api.ops = false
})

describe('Org profile', () => {
  it('heads the page with the org name, its members and its links', () => {
    renderAt('/orgs/nerdz-fleet')
    expect(screen.getByRole('heading', { level: 1, name: 'Nerdz Fleet' })).toBeInTheDocument()
    expect(screen.getByText('3 members on SC Bridge, 48 on RSI. Founded 14 Mar 2026.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'RSI page' })).toHaveAttribute('href', 'https://robertsspaceindustries.com/en/orgs/NERDZ')
    expect(screen.getByRole('link', { name: 'Org settings' })).toHaveAttribute('href', '/orgs/nerdz-fleet/settings')
  })

  it('names the org in the tab title and puts the site title back after', () => {
    document.title = 'SC Bridge'
    const { unmount } = renderAt('/orgs/nerdz-fleet')
    expect(document.title).toBe('Nerdz Fleet · SC Bridge')
    unmount()
    expect(document.title).toBe('SC Bridge')
  })

  it('hides Org settings from a member', () => {
    api.profile = { ...ORG, callerRole: 'member' }
    renderAt('/orgs/nerdz-fleet')
    expect(screen.queryByRole('link', { name: 'Org settings' })).toBeNull()
  })

  it('opens on the fleet line-up, each ship linked to its page', () => {
    renderAt('/orgs/nerdz-fleet')
    expect(screen.getByRole('tab', { name: 'Fleet' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('radio', { name: 'Line-up' })).toBeChecked()
    expect(screen.getByLabelText("Nerdz Fleet's fleet to scale")).toBeInTheDocument()
  })

  it('folds copies of a ship in the list and names whose they are, with no prices', () => {
    renderAt('/orgs/nerdz-fleet?view=list')
    const list = screen.getByRole('list', { name: 'Ships' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByRole('link', { name: 'Carrack' })).toHaveAttribute('href', '/ships/carrack')
    expect(rows[0]).toHaveTextContent('× 2')
    expect(rows[0]).toHaveTextContent('Flown by Kestrel, Marlow')
    expect(rows[0]).toHaveTextContent('Officers only, Org members')
    expect(list.textContent).not.toMatch(/\$|600/)
  })

  it('lines fleet rows up: the same facts in the same cells, a missing one reading None', () => {
    renderAt('/orgs/nerdz-fleet?view=list')
    const rows = within(screen.getByRole('list', { name: 'Ships' })).getAllByRole('listitem')
    const labels = rows.map((li) => [...li.querySelectorAll('dt')].map((dt) => dt.textContent))
    expect(labels[1]).toEqual(labels[0])
  })

  it('switching view keeps the tab address', () => {
    renderAt('/orgs/nerdz-fleet')
    fireEvent.click(screen.getByRole('radio', { name: 'List' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/orgs/nerdz-fleet?view=list')
  })

  it('says how to share ships when the org fleet is empty', () => {
    api.fleet = []
    renderAt('/orgs/nerdz-fleet')
    expect(screen.getByText('No ships shared with this org yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open your fleet' })).toHaveAttribute('href', '/fleet')
  })

  it('shows a retry when the fleet fails', () => {
    api.fleetError = 'boom'
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderAt('/orgs/nerdz-fleet')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(api.refetch).toHaveBeenCalled()
    err.mockRestore()
  })

  it('keeps ?tab and drops ?tab for the fleet', () => {
    renderAt('/orgs/nerdz-fleet?tab=members')
    expect(screen.getByRole('tab', { name: 'Members' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(screen.getByRole('tab', { name: 'Fleet' }))
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/orgs\/nerdz-fleet$/)
  })

  it('lists members owners first with their roles in words', () => {
    api.members = [
      { id: 'a', userName: 'Zed', role: 'member' },
      { id: 'b', userName: 'Vengeance', role: 'owner' },
    ]
    renderAt('/orgs/nerdz-fleet?tab=members')
    const rows = within(screen.getByRole('list', { name: 'Members' })).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('VengeanceOwner')
    expect(rows[1]).toHaveTextContent('ZedMember')
  })

  it('shows the Ops tab only behind its flag', () => {
    renderAt('/orgs/nerdz-fleet')
    expect(screen.queryByRole('tab', { name: 'Ops' })).toBeNull()
  })

  it('opens the Ops tab as it is when the flag is on', () => {
    api.ops = true
    renderAt('/orgs/nerdz-fleet?tab=ops')
    expect(screen.getByText('Ops list')).toBeInTheDocument()
  })

  it('shows the charter sanitised on the About tab', () => {
    const { container } = renderAt('/orgs/nerdz-fleet?tab=about')
    const details = screen.getByText('Charter').closest('details')
    details.open = true
    fireEvent(details, new Event('toggle'))
    expect(screen.getByText('Fly safe.')).toBeInTheDocument()
    expect(container.querySelector('script')).toBeNull()
  })

  it('says the org is not there for a 404, without logging an error', () => {
    api.profile = null
    api.profileError = 'Not found'
    api.profileStatus = 404
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderAt('/orgs/nope')
    expect(screen.getByText('No such org')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See your orgs' })).toHaveAttribute('href', '/orgs')
    expect(err).not.toHaveBeenCalled()
    err.mockRestore()
  })

  it('offers a retry when the org fails to load', () => {
    api.profile = null
    api.profileError = 'boom'
    api.profileStatus = 500
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderAt('/orgs/nerdz-fleet')
    expect(screen.getByText("The org didn't load")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(api.refetch).toHaveBeenCalled()
    err.mockRestore()
  })
})
