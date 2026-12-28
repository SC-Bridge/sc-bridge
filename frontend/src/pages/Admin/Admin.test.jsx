import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

const { session, admin, syncState, triggerRSISync, triggerFullSync } = vi.hoisted(() => ({
  session: { user: { id: 'me', role: 'super_admin' } },
  admin: {
    listUsers: vi.fn(),
    setRole: vi.fn(),
    banUser: vi.fn(),
    unbanUser: vi.fn(),
    removeUser: vi.fn(),
    impersonateUser: vi.fn(),
  },
  syncState: { data: [], loading: false, error: null, refetch: vi.fn() },
  triggerRSISync: vi.fn(),
  triggerFullSync: vi.fn(),
}))

vi.mock('../../lib/auth-client', () => ({
  useSession: () => ({ data: session, isPending: false }),
  authClient: { admin },
}))

vi.mock('../../hooks/useAPI', () => ({
  useSyncStatus: () => syncState,
  triggerRSISync: (...a) => triggerRSISync(...a),
  triggerFullSync: (...a) => triggerFullSync(...a),
  triggerUexSync: vi.fn(),
}))

import Admin from './index'
import AdminSignedOut from './AdminSignedOut'
import { adminRequest } from './adminApi'
import {
  tabForPath, syncSummary, conceptSlug, filterUsers, captureFacts, roleChangeText, adminDate, iniKeyCount, makerOptions,
} from './adminFacts'

// Answers fetch by method and path. routes: { 'GET /api/patches': body or fn }.
function serve(routes) {
  global.fetch = vi.fn(async (url, init = {}) => {
    const path = String(url).split('?')[0]
    const key = `${init.method || 'GET'} ${path}`
    const hit = routes[key]
    if (hit === undefined) return { ok: false, status: 404, json: async () => ({ error: 'not mocked' }) }
    const value = typeof hit === 'function' ? hit(init) : hit
    if (value && value.__status) return { ok: false, status: value.__status, json: async () => value.body }
    return { ok: true, status: 200, json: async () => value }
  })
}

function Where() {
  const { pathname } = useLocation()
  return <p data-testid="where">{pathname}</p>
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin/*" element={<Admin />} />
        <Route path="/users" element={<Admin />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}

const sentBody = (call) => JSON.parse(call[1].body)
const callsTo = (method, path) => global.fetch.mock.calls.filter(([u, i = {}]) => String(u).split('?')[0] === path && (i.method || 'GET') === method)

describe('adminFacts', () => {
  it('maps every address to its tab', () => {
    expect(tabForPath('/admin')).toBe('overview')
    expect(tabForPath('/admin/cache')).toBe('cache')
    expect(tabForPath('/admin/nope')).toBe('overview')
    expect(tabForPath('/users')).toBe('users')
    expect(tabForPath('/admin/users')).toBe('users')
  })

  it('says what a manual sync did in words', () => {
    expect(syncSummary('uex', { commodities: 1, items: 2400, errors: ['x', 'y'] })).toBe('1 commodity, 2,400 items, 2 errors')
    expect(syncSummary('rsi', { ships: 12 })).toBe('12 ships')
    expect(syncSummary('rsi', {})).toBe('Sync queued')
    expect(syncSummary('other', null)).toBe('Done')
  })

  it('makes a concept ship slug from the maker prefix and the name', () => {
    const aegis = { name: 'Aegis Dynamics', slug: 'aeg', ship_slug_prefix: 'aegs' }
    expect(conceptSlug('Aegis Odin', aegis)).toBe('aegs-odin')
    expect(conceptSlug('Hammer Head II', { name: 'Aegis Dynamics', slug: 'aeg' })).toBe('aeg-hammer-head-ii')
    expect(conceptSlug('', aegis)).toBe('')
  })

  it('lists makers with the most ships first', () => {
    expect(makerOptions([{ id: 1, name: 'Tumbril', ship_count: 3 }, { id: 2, name: 'Anvil', code: 'ANVL', ship_count: 30 }]))
      .toEqual([{ value: '2', label: 'Anvil (ANVL)' }, { value: '1', label: 'Tumbril' }])
  })

  it('filters accounts by name, email and role', () => {
    const users = [{ name: 'Mr_Xul', email: 'x@a.test', role: 'admin' }, { name: null, email: 'spam@b.test' }]
    expect(filterUsers(users, 'xul', 'all')).toHaveLength(1)
    expect(filterUsers(users, 'SPAM', 'all')).toHaveLength(1)
    expect(filterUsers(users, '', 'user')).toEqual([users[1]])
  })

  it('reads a capture and a role change in words', () => {
    expect(captureFacts({ kind: 'Hangar decoration', seen_count: 1, matched_paint_image: 'https://imagedelivery.net/a/b/public' }))
      .toEqual({ matched: true, onCdn: true, isNew: true })
    expect(captureFacts({ seen_count: 4 })).toEqual({ matched: false, onCdn: false, isNew: false })
    expect(roleChangeText({ name: 'Mr_Xul', currentRole: 'user', role: 'super_admin' })).toMatch(/^Mr_Xul goes from Player to Super admin\. A super admin/)
  })

  it('reads D1 times as UTC and counts ini keys', () => {
    expect(adminDate('2026-12-28 04:00:00', 'UTC')).toBe('28 Dec 2026, 4:00 am')
    expect(adminDate(null, 'UTC')).toBeNull()
    expect(iniKeyCount('a=1\n; comment\nb=2')).toBe(2)
  })
})

describe('adminRequest', () => {
  it('sends an empty JSON body with a delete and throws the server error', async () => {
    serve({ 'DELETE /api/x': { __status: 409, body: { error: 'In use' } } })
    await expect(adminRequest('/api/x', { method: 'DELETE' })).rejects.toThrow('In use')
    expect(global.fetch.mock.calls[0][1].body).toBe('{}')
  })
})

describe('Admin page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    session.user.role = 'super_admin'
    admin.listUsers.mockResolvedValue({ data: { users: [] } })
    serve({ 'GET /api/admin/invites': [] })
  })

  it('has one heading, a tab per section and the overview links', () => {
    renderAt('/admin')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const tabs = screen.getAllByRole('tab').map((t) => t.textContent)
    expect(tabs).toEqual(['Overview', 'Versions', 'Data', 'Sync', 'Cache', 'Packs', 'Users'])
    const list = screen.getByRole('list', { name: 'Admin sections' })
    expect(within(list).getAllByRole('link').map((a) => a.getAttribute('href'))).toContain('/admin/packs')
  })

  it('opens the Users tab at /users and goes to a tab’s own address', async () => {
    renderAt('/users')
    expect(screen.getByRole('tab', { name: 'Users' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(screen.getByRole('tab', { name: 'Cache' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/admin/cache')
  })

  it('explains itself while signed out and offers sign in', () => {
    render(<MemoryRouter><AdminSignedOut /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1, name: 'Admin' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
  })
})

describe('Versions', () => {
  beforeEach(() => vi.clearAllMocks())

  it('asks before changing the default, naming the version, then saves it', async () => {
    serve({
      'GET /api/patches': [{ code: '4.10.3-live', channel: 'LIVE', is_default: 1 }, { code: '5.0.1-ptu', channel: 'PTU', is_default: 0, build_number: '128' }],
      'PUT /api/admin/versions/default': { code: '5.0.1-ptu', channel: 'PTU', cache_purged: 41 },
    })
    renderAt('/admin/versions')
    expect((await screen.findAllByText('Players see this')).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Set as default 5.0.1-ptu' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/sees 5\.0\.1-ptu \(PTU\)/)).toBeInTheDocument()
    expect(callsTo('PUT', '/api/admin/versions/default')).toHaveLength(0)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Set as default' }))
    expect(await screen.findByText('Players now see 5.0.1-ptu (PTU). 41 cached answers cleared.')).toBeInTheDocument()
    expect(sentBody(callsTo('PUT', '/api/admin/versions/default')[0])).toEqual({ code: '5.0.1-ptu' })
  })

  it('asks before clearing preview data and sends the channel', async () => {
    serve({ 'GET /api/patches': [], 'DELETE /api/admin/versions/ptu': { channel: 'EPTU', tables_purged: 64 } })
    renderAt('/admin/versions')
    fireEvent.change(screen.getByLabelText('Channel'), { target: { value: 'EPTU' } })
    fireEvent.click(screen.getByRole('button', { name: 'Clear EPTU data' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/can’t be undone/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Clear EPTU data' }))
    expect(await screen.findByText('Cleared EPTU’s data from 64 tables.')).toBeInTheDocument()
    expect(sentBody(callsTo('DELETE', '/api/admin/versions/ptu')[0])).toEqual({ channel: 'EPTU' })
  })

  it('shows an error with a retry when the versions fail to load', async () => {
    serve({ 'GET /api/patches': { __status: 500, body: {} } })
    renderAt('/admin/versions')
    expect(await screen.findByText('Unable to load the game versions')).toBeInTheDocument()
    serve({ 'GET /api/patches': [{ code: '4.10.3-live', channel: 'LIVE', is_default: 1 }] })
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect((await screen.findAllByText('Players see this')).length).toBeGreaterThan(0)
  })
})

describe('Sync', () => {
  beforeEach(() => { vi.clearAllMocks(); syncState.data = []; syncState.error = null })

  it('runs a sync and says what it did', async () => {
    triggerRSISync.mockResolvedValue({ ships: 3, paints: 9 })
    renderAt('/admin/sync')
    expect(screen.getByText('No syncs yet')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Run the RSI sync' }))
    expect(await screen.findByText('Finished: 3 ships, 9 paints.')).toBeInTheDocument()
  })

  it('asks before the full sync', async () => {
    triggerFullSync.mockResolvedValue({})
    renderAt('/admin/sync')
    fireEvent.click(screen.getByRole('button', { name: 'Run the full sync' }))
    expect(triggerFullSync).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Run the full sync' }))
    expect(await screen.findByText('The full sync has started.')).toBeInTheDocument()
  })

  it('lists recent syncs with their result in words', () => {
    syncState.data = [{ status: 'error', source_label: 'UEX prices', record_count: 0, started_at: '2026-12-28 05:30:00', error_message: 'UEX answered 503' }]
    renderAt('/admin/sync')
    const table = screen.getByRole('table', { name: 'Recent syncs' })
    expect(within(table).getByText('Failed')).toBeInTheDocument()
    expect(within(table).getByText('UEX answered 503')).toBeInTheDocument()
  })
})

describe('Packs', () => {
  beforeEach(() => vi.clearAllMocks())
  const packs = { packs: [{ name: 'starstrings', label: 'StarStrings', version_code: '4.10.3-live', key_count: 3120, sort_order: 0, is_active: 1 }] }

  it('asks before deleting and keeps the pack when the server refuses', async () => {
    serve({
      'GET /api/admin/localization/overlay-packs': packs,
      'DELETE /api/admin/localization/overlay-pack/starstrings': { __status: 411, body: { error: 'Content-Length header required' } },
    })
    renderAt('/admin/packs')
    fireEvent.click(await screen.findByRole('button', { name: 'Delete StarStrings' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/starstrings/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete the pack' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Content-Length header required')
    expect(screen.getByRole('button', { name: 'Delete StarStrings' })).toBeInTheDocument()
    expect(callsTo('DELETE', '/api/admin/localization/overlay-pack/starstrings')[0][1].body).toBe('{}')
  })

  it('turns a pack off', async () => {
    serve({ 'GET /api/admin/localization/overlay-packs': packs, 'PATCH /api/admin/localization/overlay-pack/starstrings': { ok: true } })
    renderAt('/admin/packs')
    fireEvent.click(await screen.findByRole('button', { name: 'Turn off StarStrings' }))
    await waitFor(() => expect(callsTo('PATCH', '/api/admin/localization/overlay-pack/starstrings')).toHaveLength(1))
    expect(sentBody(callsTo('PATCH', '/api/admin/localization/overlay-pack/starstrings')[0])).toEqual({ is_active: false })
  })
})

describe('Data', () => {
  beforeEach(() => vi.clearAllMocks())
  const base = {
    'GET /api/admin/manufacturers': [{ id: 1, name: 'Aegis Dynamics', slug: 'aeg', ship_slug_prefix: 'aegs', ship_count: 30 }],
    'GET /api/admin/image-captures': { total: 1, kinds: [{ kind: 'Skin', cnt: 1 }], captures: [{ id: 11, url: '/a.jpg', title: 'Carrack Paint', kind: 'Skin', seen_count: 3 }] },
    'GET /api/admin/item-media': { items: [{ id: 5, title: 'Self-Land Hangar', cf_image_url: '/b.jpg', reference_count: 48 }] },
    'GET /api/admin/item-media/gap-titles': { titles: [] },
  }

  it('fills the concept ship slug from the name and maker', async () => {
    serve(base)
    renderAt('/admin/data')
    await screen.findByRole('option', { name: 'Aegis Dynamics' })
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Aegis Odin' } })
    fireEvent.change(screen.getByLabelText('Maker'), { target: { value: '1' } })
    await waitFor(() => expect(screen.getByLabelText(/^Slug/)).toHaveValue('aegs-odin'))
  })

  it('keeps an ignored capture when the server refuses, and says so', async () => {
    serve({ ...base, 'DELETE /api/admin/image-captures/11': { __status: 411, body: { error: 'Content-Length header required' } } })
    renderAt('/admin/data')
    fireEvent.click(await screen.findByRole('button', { name: 'Ignore Carrack Paint' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Discard' }))
    expect(await screen.findByText('Content-Length header required')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ignore Carrack Paint' })).toBeInTheDocument()
  })

  it('removes an item picture after asking in a dialog', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm')
    serve({ ...base, 'DELETE /api/admin/item-media/5': { ok: true } })
    renderAt('/admin/data')
    fireEvent.click(await screen.findByRole('button', { name: 'Remove the picture for Self-Land Hangar' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove the picture' }))
    expect(await screen.findByText('Removed the picture for Self-Land Hangar.')).toBeInTheDocument()
    expect(confirmSpy).not.toHaveBeenCalled()
    expect(callsTo('DELETE', '/api/admin/item-media/5')[0][1].body).toBe('{}')
  })
})

describe('Users', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    session.user.role = 'super_admin'
    admin.listUsers.mockResolvedValue({
      data: {
        users: [
          { id: 'me', name: 'SCBridge Admin', email: 'me@a.test', role: 'super_admin', createdAt: '2026-01-02T00:00:00Z' },
          { id: 'u2', name: 'Mr_Xul', email: 'x@a.test', role: 'admin' },
          { id: 'u4', name: null, email: 'gone@a.test', role: 'user', deletedAt: '2026-09-01' },
        ],
      },
    })
    serve({ 'GET /api/admin/invites': [{ token: 'a1b2c3d4e5f6', created_at: '2026-12-20 08:00:00', used_at: null }], 'POST /api/admin/invites': { url: 'https://scbridge.app/invite/zz', token: 'zz' } })
  })

  it('lists accounts and locks your own and deleted ones', async () => {
    renderAt('/admin/users')
    expect(await screen.findByLabelText('Role for Mr_Xul')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete SCBridge Admin' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Ban gone@a.test' })).toBeDisabled()
    expect(screen.getByLabelText('Role for gone@a.test')).toBeDisabled()
    expect(screen.getByText('Deleted')).toBeInTheDocument()
  })

  it('asks before a role change and shows the server’s refusal', async () => {
    admin.setRole.mockResolvedValue({ error: { message: 'You cannot do that' } })
    renderAt('/admin/users')
    fireEvent.change(await screen.findByLabelText('Role for Mr_Xul'), { target: { value: 'super_admin' } })
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/Mr_Xul goes from Admin to Super admin/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make super admin' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('You cannot do that')
    expect(admin.setRole).toHaveBeenCalledWith({ userId: 'u2', role: 'super_admin' })
  })

  it('searches the accounts', async () => {
    renderAt('/admin/users')
    await screen.findByLabelText('Role for Mr_Xul')
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search by name or email' }), { target: { value: 'xul' } })
    expect(screen.queryByLabelText('Role for SCBridge Admin')).not.toBeInTheDocument()
    expect(screen.getByText('1 of 3 accounts match.')).toBeInTheDocument()
  })

  it('asks before making an invite link, then shows it', async () => {
    renderAt('/admin/users')
    expect((await screen.findAllByText('Not used yet')).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Make an invite link' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Make the link' }))
    expect(await screen.findByLabelText('New invite link')).toHaveValue('https://scbridge.app/invite/zz')
  })
})
