import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import OrgOpsList from './index'
import CreateOp from './CreateOp'
import OpDetail from './OpDetail'
import JoinOp from './JoinOp'
import OpSignedOut from './OpSignedOut'

const api = vi.hoisted(() => ({
  ops: null,
  op: null,
  opError: null,
  opStatus: null,
  publicOp: null,
  publicStatus: null,
  session: { user: { id: 'lead' } },
  refetch: vi.fn(),
  calls: {},
}))

function action(name) {
  return (...args) => {
    api.calls[name] = args
    const r = api.calls[`${name}:result`]
    return r instanceof Error ? Promise.reject(r) : Promise.resolve(r ?? { ok: true })
  }
}

vi.mock('../../hooks/useAPI', () => ({
  useOrgOps: (slug, status) => { api.calls.listStatus = status; return { data: api.ops, loading: false, error: null, refetch: api.refetch } },
  useOrgOp: () => ({ data: api.op, loading: false, error: api.opError, errorStatus: api.opStatus, refetch: api.refetch }),
  useOpTypes: () => ({ data: { types: [{ key: 'mining', label: 'Mining Run' }, { key: 'cargo', label: 'Cargo Haul' }] }, error: null }),
  usePublicOp: () => ({ data: api.publicOp, loading: false, error: api.publicStatus ? 'x' : null, errorStatus: api.publicStatus, refetch: api.refetch }),
  createOp: action('createOp'),
  shareOpLink: action('shareOpLink'),
  joinOp: action('joinOp'),
  leaveOp: action('leaveOp'),
  setOpStatus: action('setOpStatus'),
  completeOp: action('completeOp'),
  logOpEarning: action('logOpEarning'),
  markOpPaid: action('markOpPaid'),
  rateOpCrew: action('rateOpCrew'),
  joinOpByCode: action('joinOpByCode'),
}))

vi.mock('../../lib/auth-client', () => ({
  useSession: () => ({ data: api.session, isPending: false }),
}))

const OP = {
  op: {
    id: 7, name: 'Halo run', status: 'active', description: 'Meet at Tressler.', op_type_label: 'Mining Run',
    created_by: 'lead', creator_name: 'Bo', join_code: null, created_at: '2026-12-26 06:00:00', started_at: '2026-12-27 07:05:00',
  },
  participants: [
    { id: 1, user_id: 'lead', user_name: 'Bo', role: 'leader' },
    { id: 2, user_id: 'crew', user_name: 'Ash', role: 'member' },
  ],
  ships: [{ id: 1, vehicle_name: 'Prospector', vehicle_slug: 'prospector', owner_name: 'Ash', render: null }],
  earnings: [{ id: 1, amount: 412000, logged_by_name: 'Bo', note: 'First haul' }],
  capital: [],
  payouts: [],
  callerRole: 'member',
}

function Where() {
  const loc = useLocation()
  return <p data-testid="where">{loc.pathname}{loc.search}|{loc.state?.from?.pathname ?? ''}</p>
}

const renderAt = (path, element, routePath) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path={routePath} element={<>{element}<Where /></>} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)

const renderOp = () => renderAt('/orgs/nerdz-fleet/ops/7', <OpDetail />, '/orgs/:slug/ops/:opId')

beforeEach(() => {
  api.ops = null
  api.op = structuredClone(OP)
  api.opError = null
  api.opStatus = null
  api.publicOp = null
  api.publicStatus = null
  api.session = { user: { id: 'lead' } }
  api.refetch.mockReset()
  api.calls = {}
})

describe('Ops tab', () => {
  it('lists the ops with their status in words, each linking to its page', () => {
    api.ops = { ops: [{ id: 7, name: 'Halo run', status: 'active', op_type_label: 'Mining Run', participant_count: 2, creator_name: 'Bo' }] }
    renderAt('/orgs/nerdz-fleet?tab=ops', <OrgOpsList slug="nerdz-fleet" onCreateOp={() => {}} />, '/orgs/:slug')
    const link = screen.getByRole('link', { name: /Halo run/ })
    expect(link).toHaveAttribute('href', '/orgs/nerdz-fleet/ops/7')
    expect(link).toHaveTextContent('Under way')
  })

  it('keeps the filter in ?opStatus', () => {
    api.ops = { ops: [] }
    renderAt('/orgs/nerdz-fleet?tab=ops', <OrgOpsList slug="nerdz-fleet" />, '/orgs/:slug')
    fireEvent.click(screen.getByRole('radio', { name: 'Finished' }))
    expect(screen.getByTestId('where')).toHaveTextContent('opStatus=completed')
    expect(api.calls.listStatus).toBe('completed')
    expect(screen.getByText('No ops that are finished')).toBeInTheDocument()
  })

  it('says there are no ops yet and offers the first one', () => {
    api.ops = { ops: [] }
    const onCreate = vi.fn()
    renderAt('/orgs/nerdz-fleet?tab=ops', <OrgOpsList slug="nerdz-fleet" onCreateOp={onCreate} />, '/orgs/:slug')
    fireEvent.click(screen.getByRole('button', { name: 'Set up the first op' }))
    expect(onCreate).toHaveBeenCalled()
  })
})

describe('New op', () => {
  it('sets up the op and opens its page', async () => {
    api.calls['createOp:result'] = { ok: true, id: 9 }
    renderAt('/orgs/nerdz-fleet?tab=ops', <CreateOp slug="nerdz-fleet" onClose={() => {}} />, '/orgs/:slug')
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: ' Cargo night ' } })
    fireEvent.change(screen.getByLabelText('Kind of op'), { target: { value: 'cargo' } })
    fireEvent.click(screen.getByRole('button', { name: 'Set up the op' }))
    expect(await screen.findByText('/orgs/nerdz-fleet/ops/9|')).toBeInTheDocument()
    expect(api.calls.createOp).toEqual(['nerdz-fleet', { name: 'Cargo night', op_type: 'cargo', description: null }])
    expect(api.calls.shareOpLink).toBeUndefined()
  })

  it('makes the join link straight after when ticked', async () => {
    api.calls['createOp:result'] = { ok: true, id: 9 }
    renderAt('/orgs/nerdz-fleet?tab=ops', <CreateOp slug="nerdz-fleet" onClose={() => {}} />, '/orgs/:slug')
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Cargo night' } })
    fireEvent.click(screen.getByLabelText('Make a join link now'))
    fireEvent.click(screen.getByRole('button', { name: 'Set up the op' }))
    expect(await screen.findByText('/orgs/nerdz-fleet/ops/9|')).toBeInTheDocument()
    expect(api.calls.shareOpLink).toEqual(['nerdz-fleet', 9])
  })
})

describe('Op page', () => {
  it('shows the op with its crew, ships and take', () => {
    renderOp()
    expect(screen.getByRole('heading', { level: 1, name: 'Halo run' })).toBeInTheDocument()
    expect(screen.getByText('Under way')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Crew' })).getByText('Bo (you)')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Prospector' })).toHaveAttribute('href', '/ships/prospector')
    expect(screen.getByText('412,000 aUEC', { selector: 'h2 + p' })).toBeInTheDocument()
  })

  it('lets a player not on the op join in one step and confirms it', async () => {
    api.session = { user: { id: 'stranger' } }
    renderOp()
    fireEvent.click(screen.getByRole('button', { name: 'Join the op' }))
    expect(await screen.findByRole('status')).toHaveTextContent("You're on the op.")
    expect(api.calls.joinOp).toEqual(['nerdz-fleet', '7'])
    expect(api.refetch).toHaveBeenCalled()
  })

  it('says when an action failed', async () => {
    api.session = { user: { id: 'stranger' } }
    api.calls['joinOp:result'] = new Error('Already joined')
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderOp()
    fireEvent.click(screen.getByRole('button', { name: 'Join the op' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("That didn't work: Already joined")
    err.mockRestore()
  })

  it('logs what the crew made, checking the amount first', async () => {
    renderOp()
    fireEvent.click(screen.getByRole('button', { name: 'Log what you made' }))
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '12.5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log it' }))
    expect(screen.getByText('Type a whole number of aUEC, 1 or more.')).toBeInTheDocument()
    expect(api.calls.logOpEarning).toBeUndefined()
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '88,500' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log it' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Logged.')
    expect(api.calls.logOpEarning).toEqual(['nerdz-fleet', '7', 88500, ''])
  })

  it('asks before cancelling the op', async () => {
    renderOp()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel the op' }))
    const dialog = await screen.findByRole('dialog', { name: 'Cancel Halo run?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel the op' }))
    expect(await screen.findByRole('status')).toHaveTextContent('The op is cancelled.')
    expect(api.calls.setOpStatus).toEqual(['nerdz-fleet', '7', 'cancelled'])
  })

  it('asks before sharing a join link, then shows the link', async () => {
    renderOp()
    fireEvent.click(screen.getByRole('button', { name: 'Share a join link' }))
    const dialog = await screen.findByRole('dialog', { name: 'Share a join link?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make the link' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Join link made.')
    expect(api.calls.shareOpLink).toEqual(['nerdz-fleet', '7'])
  })

  it('shows the leader the join link with when it runs out', () => {
    api.op.op.join_code = 'HALO7Q'
    api.op.op.join_code_expires_at = '2099-01-01 00:00:00'
    renderOp()
    expect(screen.getByLabelText('Join link').value).toMatch(/\/join\/HALO7Q$/)
    expect(screen.getByText(/Anyone with the link can see the op and join it until/)).toBeInTheDocument()
  })

  it('lets the leader mark pay as paid', async () => {
    api.op.op.status = 'completed'
    api.op.payouts = [{ user_id: 'crew', user_name: 'Ash', amount: 300250, paid: 0 }]
    renderOp()
    fireEvent.click(screen.getByRole('button', { name: 'Mark paid' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Ash is marked paid.')
    expect(api.calls.markOpPaid).toEqual(['nerdz-fleet', '7', 'crew'])
  })

  it('rates a crewmate on a finished op with a score for each thing', async () => {
    api.op.op.status = 'completed'
    renderOp()
    fireEvent.click(screen.getByRole('button', { name: 'Rate Ash' }))
    const dialog = await screen.findByRole('dialog', { name: 'Rate Ash' })
    const save = within(dialog).getByRole('button', { name: 'Save the rating' })
    expect(save).toBeDisabled()
    for (const group of within(dialog).getAllByRole('radiogroup')) fireEvent.click(within(group).getByRole('radio', { name: '4' }))
    fireEvent.click(save)
    expect(await screen.findByText('Your rating of Ash is saved.')).toBeInTheDocument()
    expect(api.calls.rateOpCrew[2]).toBe('crew')
    expect(api.calls.rateOpCrew[3]).toEqual([
      { category: 'reliability', score: 4 }, { category: 'skill', score: 4 },
      { category: 'communication', score: 4 }, { category: 'fairness', score: 4 },
    ])
  })

  it('says no such op for a 404', () => {
    api.op = null
    api.opError = 'Not found'
    api.opStatus = 404
    renderOp()
    expect(screen.getByText('No such op')).toBeInTheDocument()
  })

  it('offers a retry when the op fails to load', () => {
    api.op = null
    api.opError = 'boom'
    api.opStatus = 500
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderOp()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(api.refetch).toHaveBeenCalled()
    err.mockRestore()
  })
})

const PUBLIC = { op: { id: 7, name: 'Halo run', status: 'active', op_type_label: 'Mining Run', org_name: 'Nerdz Fleet', org_slug: 'nerdz-fleet', participant_count: 2, join_code_expires_at: null } }
const renderJoin = () => renderAt('/join/HALO7Q', <JoinOp />, '/join/:code')

describe('Join page', () => {
  it('joins in one step and opens the op', async () => {
    api.publicOp = PUBLIC
    api.calls['joinOpByCode:result'] = { ok: true, org_slug: 'nerdz-fleet', op_id: 7 }
    renderJoin()
    expect(screen.getByRole('heading', { level: 1, name: 'Halo run' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Join the op' }))
    expect(await screen.findByText('/orgs/nerdz-fleet/ops/7|')).toBeInTheDocument()
    expect(api.calls.joinOpByCode).toEqual(['HALO7Q'])
  })

  it('signed out, offers sign in that comes back to the link', () => {
    api.publicOp = PUBLIC
    api.session = null
    renderJoin()
    fireEvent.click(screen.getByRole('link', { name: 'Sign in' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/login|/join/HALO7Q')
  })

  it('says a finished op is not taking crew', () => {
    api.publicOp = { op: { ...PUBLIC.op, status: 'completed' } }
    renderJoin()
    expect(screen.getByText("This op is finished and isn't taking crew.")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Join the op' })).toBeNull()
  })

  it('says when a link has run out or does not work', () => {
    api.publicStatus = 410
    const { unmount } = renderJoin()
    expect(screen.getByText('This link has run out')).toBeInTheDocument()
    unmount()
    api.publicStatus = 404
    renderJoin()
    expect(screen.getByText("This link doesn't work")).toBeInTheDocument()
  })
})

describe('Op page signed out', () => {
  it('says what an op is and offers sign in back to this op', () => {
    renderAt('/orgs/nerdz-fleet/ops/7', <OpSignedOut />, '/orgs/:slug/ops/:opId')
    expect(screen.getByRole('heading', { level: 1, name: 'Org op' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'Sign in' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/login|/orgs/nerdz-fleet/ops/7')
  })
})
