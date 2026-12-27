import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

const auth = vi.hoisted(() => ({
  user: { id: 'u1', name: 'Jean', email: 'jean@example.test', role: 'user' },
  updateUser: vi.fn(async () => ({ data: {} })),
  changeEmail: vi.fn(async () => ({ data: {} })),
  getSession: vi.fn(async () => ({})),
  signOut: vi.fn(async () => {}),
  social: vi.fn(async () => {}),
}))

vi.mock('../../lib/auth-client', () => ({
  useSession: () => ({ data: { user: auth.user, session: { token: 't' } }, isPending: false }),
  signOut: auth.signOut,
  signIn: { social: auth.social },
  authClient: {
    updateUser: auth.updateUser,
    changeEmail: auth.changeEmail,
    getSession: auth.getSession,
    listSessions: async () => ({ data: [] }),
    passkey: { listUserPasskeys: async () => ({ data: [] }) },
  },
}))

import Account from './index'
import AccountSignedOut from './AccountSignedOut'

let calls
let api
function mockApi(overrides = {}) {
  calls = []
  api = {
    status: { features: { multiAccount: true } },
    providers: { providers: ['credential', 'discord'], hasPassword: true, availableProviders: ['discord', 'google'] },
    rsi: {
      profile: { handle: 'Jean', display_name: 'Jean', citizen_record: '#42', orgs: [{ slug: 'NERDZ', name: 'Nerdz Fleet', is_main: true }], fetched_at: '2026-12-20T10:00:00Z', verified_handle: 'Jean' },
      extensionProfile: null,
      verification: { verified: true, source: 'manual', pending: false },
    },
    avatar: { userImage: 'https://example.test/me.webp', gravatarUrl: null, gravatarOptedOut: false, rsiAvatarUrl: 'https://example.test/rsi.webp' },
    ...overrides,
  }
  global.fetch = vi.fn((url, opts = {}) => {
    const u = String(url)
    const method = opts.method || 'GET'
    const body = typeof opts.body === 'string' ? JSON.parse(opts.body) : undefined
    calls.push({ u, method, body })
    const reply = (data, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => data })
    if (u.includes('/api/status')) return reply(api.status)
    if (u.includes('/api/account/providers')) return reply(api.providers)
    if (u.includes('/api/account/rsi-profile')) return reply(api.rsi)
    if (u.includes('/api/account/avatar-info')) return reply(api.avatar)
    if (u.includes('/api/account/rsi-verify/generate')) return reply({ verification_key: 'scb-key-123' })
    if (u.includes('/api/account/rsi-verify/check')) return reply({ verified: true, message: 'Your RSI handle is verified.' })
    if (u.includes('/api/rsi-accounts')) return reply({ accounts: [], palette: [] })
    if (u.includes('/api/settings/preferences')) return reply({ timezone: 'UTC' })
    return reply({ ok: true })
  })
}

function Where() {
  const loc = useLocation()
  return <output data-testid="where">{loc.pathname}{loc.search}{loc.hash}</output>
}

function renderAccount(entry = '/account') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/account" element={<><Account /><Where /></>} />
        <Route path="/login" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  mockApi()
  Object.values(auth).forEach((f) => typeof f === 'function' && f.mockClear?.())
})

describe('Account tabs', () => {
  it('shows one heading and the nine tabs, Profile first', async () => {
    renderAccount()
    expect(screen.getByRole('heading', { level: 1, name: 'Account' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(9))
    expect(screen.getByRole('tab', { name: 'Profile' })).toHaveAttribute('aria-selected', 'true')
  })

  it('gives each tab its own address', async () => {
    renderAccount()
    fireEvent.click(await screen.findByRole('tab', { name: 'Linked accounts' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/account?tab=linked')
    expect(await screen.findByRole('heading', { name: 'How you sign in' })).toBeInTheDocument()
  })

  it('opens the matching tab from an old section link', async () => {
    renderAccount('/account#section-rsi')
    expect(await screen.findByRole('tab', { name: 'RSI profile' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByRole('link', { name: 'Jean' })).toHaveAttribute('href', 'https://robertsspaceindustries.com/en/citizens/Jean')
  })
})

describe('Profile tab', () => {
  it('saves the display name only once it changes', async () => {
    renderAccount()
    const save = await screen.findByRole('button', { name: 'Save name' })
    expect(save).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Jean-Luc' } })
    fireEvent.click(save)
    await waitFor(() => expect(auth.updateUser).toHaveBeenCalledWith({ name: 'Jean-Luc' }))
    expect(await screen.findByText('Your name is saved.')).toHaveAttribute('role', 'status')
  })

  it('sends a confirmation link to a new email address', async () => {
    renderAccount()
    fireEvent.click(await screen.findByRole('button', { name: 'Change email' }))
    fireEvent.change(screen.getByLabelText('New email address'), { target: { value: 'new@example.test' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send the link' }))
    await waitFor(() => expect(auth.changeEmail).toHaveBeenCalledWith({ newEmail: 'new@example.test', callbackURL: '/account?emailChanged=true' }))
    expect(await screen.findByText('We sent a link to new@example.test. Open it to confirm the change.')).toBeInTheDocument()
  })

  it('goes back to the default picture with a request the server accepts', async () => {
    renderAccount()
    fireEvent.click(await screen.findByRole('button', { name: 'Use the default picture' }))
    await waitFor(() => {
      const del = calls.find((c) => c.method === 'DELETE' && c.u === '/api/account/avatar')
      expect(del.body).toEqual({})
    })
    expect(await screen.findByText('You’re back to the default picture.')).toBeInTheDocument()
  })

  it('confirms a changed email address after the link is opened', async () => {
    renderAccount('/account?emailChanged=true')
    expect(await screen.findByText('Your email address is changed.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/account$/))
  })
})

describe('RSI profile tab', () => {
  it('walks an unlinked player through verifying by hand', async () => {
    mockApi({ rsi: { profile: null, extensionProfile: null, verification: { verified: false, pending: false } } })
    renderAccount('/account?tab=rsi')
    fireEvent.change(await screen.findByLabelText('Your RSI handle'), { target: { value: 'Jean' } })
    fireEvent.click(screen.getByRole('button', { name: 'Make a key' }))
    expect(await screen.findByText('scb-key-123')).toBeInTheDocument()
    expect(calls.find((c) => c.u.endsWith('/rsi-verify/generate')).body).toEqual({ handle: 'Jean' })
    fireEvent.click(screen.getByRole('button', { name: 'Check my bio' }))
    await waitFor(() => expect(calls.find((c) => c.u.endsWith('/rsi-verify/check')).body).toEqual({}))
  })

  it('lists the orgs on a verified profile', async () => {
    renderAccount('/account?tab=rsi')
    expect(await screen.findByRole('link', { name: 'Nerdz Fleet' })).toHaveAttribute('href', 'https://robertsspaceindustries.com/orgs/NERDZ')
    expect(screen.getByText('Main org')).toBeInTheDocument()
    expect(screen.getByText(/^Last synced from RSI \d{1,2} Dec 2026, \d{1,2}:\d{2} [ap]m\.$/)).toBeInTheDocument()
  })
})

describe('Linked accounts tab', () => {
  it('asks before unlinking and keeps a lone method', async () => {
    renderAccount('/account?tab=linked')
    fireEvent.click(await screen.findByRole('button', { name: 'Unlink Discord' }))
    const dialog = await screen.findByRole('dialog', { name: 'Unlink Discord?' })
    expect(calls.some((c) => c.u.endsWith('/unlink-provider'))).toBe(false)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unlink Discord' }))
    await waitFor(() => expect(calls.find((c) => c.u.endsWith('/unlink-provider')).body).toEqual({ providerId: 'discord' }))
  })

  it('offers only providers not linked yet', async () => {
    mockApi({ providers: { providers: ['discord'], hasPassword: false, availableProviders: ['discord', 'google'] } })
    renderAccount('/account?tab=linked')
    expect(await screen.findByText('Your only way to sign in, so it stays')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Link Google' }))
    expect(auth.social).toHaveBeenCalledWith({ provider: 'google', callbackURL: '/account?tab=linked' })
  })
})

describe('Data and privacy tab', () => {
  it('says what goes and waits for DELETE before deleting the account', async () => {
    renderAccount('/account?tab=data')
    fireEvent.click(await screen.findByRole('button', { name: 'Delete my account' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete your account?' })
    expect(within(dialog).getByRole('list', { name: 'What is deleted' })).toHaveTextContent('Your fleet, hangar, pledges, buy-backs and paints')
    const go = within(dialog).getByRole('button', { name: 'Delete my account' })
    expect(go).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText('Type DELETE to confirm'), { target: { value: 'DELETE' } })
    fireEvent.click(go)
    await waitFor(() => expect(calls.find((c) => c.method === 'DELETE' && c.u === '/api/account').body).toEqual({ confirmation: 'DELETE' }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/login'))
    expect(auth.signOut).toHaveBeenCalled()
  })
})

describe('Signed out', () => {
  it('explains the page and offers sign in', () => {
    render(<MemoryRouter><AccountSignedOut /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1, name: 'Account' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('list', { name: 'What your account holds' })).toBeInTheDocument()
  })
})
