import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'

const auth = vi.hoisted(() => ({
  user: { id: 'u1', name: 'Jean', email: 'jean@example.test', role: 'user', twoFactorEnabled: false },
  refetch: vi.fn(async () => {}),
  signOut: vi.fn(async () => {}),
  changePassword: vi.fn(async () => ({ data: {} })),
  enable: vi.fn(async () => ({ data: { totpURI: 'otpauth://totp/SC:jean?secret=JBSWY3DPEHPK3PXP', backupCodes: ['aaaa-1111', 'bbbb-2222'] } })),
  verifyTotp: vi.fn(async () => ({ data: {} })),
  disable: vi.fn(async () => ({ data: {} })),
  listPasskeys: vi.fn(async () => ({ data: [] })),
  addPasskey: vi.fn(async () => ({ data: {} })),
  updatePasskey: vi.fn(async () => ({ data: {} })),
  deletePasskey: vi.fn(async () => ({ data: {} })),
  listSessions: vi.fn(async () => ({ data: [] })),
  revokeSession: vi.fn(async () => ({ data: {} })),
  revokeSessions: vi.fn(async () => ({ data: {} })),
}))

vi.mock('../../lib/auth-client', () => ({
  useSession: () => ({ data: { user: auth.user, session: { token: 'tok-here' } }, isPending: false, refetch: auth.refetch }),
  signOut: auth.signOut,
  signIn: { social: vi.fn() },
  authClient: {
    changePassword: auth.changePassword,
    twoFactor: { enable: auth.enable, verifyTotp: auth.verifyTotp, disable: auth.disable },
    passkey: {
      listUserPasskeys: auth.listPasskeys,
      addPasskey: auth.addPasskey,
      updatePasskey: auth.updatePasskey,
      deletePasskey: auth.deletePasskey,
    },
    listSessions: auth.listSessions,
    revokeSession: auth.revokeSession,
    revokeSessions: auth.revokeSessions,
  },
}))

import Account from './index'

let calls
let providers
function mockApi() {
  calls = []
  global.fetch = vi.fn((url, opts = {}) => {
    const u = String(url)
    const body = typeof opts.body === 'string' ? JSON.parse(opts.body) : undefined
    calls.push({ u, method: opts.method || 'GET', body })
    const reply = (data, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => data })
    if (u.includes('/api/status')) return reply({ features: { multiAccount: false } })
    if (u.includes('/api/account/providers')) return reply(providers)
    if (u.includes('/api/account/set-password')) return reply({ ok: true })
    if (u.includes('/api/settings/preferences')) return reply({ timezone: 'UTC' })
    return reply({ ok: true })
  })
}

function Where() {
  const loc = useLocation()
  return <output data-testid="where">{loc.pathname}{loc.search}</output>
}

function renderTab(tab) {
  return render(
    <MemoryRouter initialEntries={[`/account?tab=${tab}`]}>
      <Routes>
        <Route path="/account" element={<><Account /><Where /></>} />
        <Route path="/login" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  providers = { providers: ['credential', 'discord'], hasPassword: true, availableProviders: [] }
  auth.user = { ...auth.user, twoFactorEnabled: false }
  Object.values(auth).forEach((f) => typeof f === 'function' && f.mockClear?.())
  auth.listPasskeys.mockResolvedValue({ data: [] })
  auth.listSessions.mockResolvedValue({ data: [] })
  mockApi()
})

describe('Password tab', () => {
  it('changes the password and says so', async () => {
    renderTab('password')
    fireEvent.change(await screen.findByLabelText('Current password'), { target: { value: 'old-pass1' } })
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'newpass12' } })
    fireEvent.change(screen.getByLabelText('Confirm the new password'), { target: { value: 'newpass12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    await waitFor(() => expect(auth.changePassword).toHaveBeenCalledWith({ currentPassword: 'old-pass1', newPassword: 'newpass12' }))
    expect(await screen.findByText('Your password is changed.')).toHaveAttribute('role', 'status')
  })

  it('says when the current password is wrong instead of claiming success', async () => {
    auth.changePassword.mockResolvedValueOnce({ error: { message: 'Invalid password' } })
    renderTab('password')
    fireEvent.change(await screen.findByLabelText('Current password'), { target: { value: 'wrong' } })
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'newpass12' } })
    fireEvent.change(screen.getByLabelText('Confirm the new password'), { target: { value: 'newpass12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid password')
    expect(screen.queryByText('Your password is changed.')).not.toBeInTheDocument()
  })

  it('checks the new password before sending it', async () => {
    renderTab('password')
    fireEvent.change(await screen.findByLabelText('Current password'), { target: { value: 'old-pass1' } })
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'abcdefgh' } })
    fireEvent.change(screen.getByLabelText('Confirm the new password'), { target: { value: 'abcdefgh' } })
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Use at least one number.')
    expect(auth.changePassword).not.toHaveBeenCalled()
  })

  it('lets a Discord-only player set a password', async () => {
    providers = { providers: ['discord'], hasPassword: false, availableProviders: [] }
    renderTab('password')
    expect(await screen.findByRole('heading', { name: 'Set a password' })).toBeInTheDocument()
    expect(screen.getByText(/You sign in with Discord/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'newpass12' } })
    fireEvent.change(screen.getByLabelText('Confirm the password'), { target: { value: 'newpass12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Set password' }))
    expect(await screen.findByText('Your password is set.')).toBeInTheDocument()
    expect(calls.find((c) => c.u.includes('/set-password'))).toMatchObject({ method: 'POST', body: { newPassword: 'newpass12' } })
  })
})

describe('Two-factor tab', () => {
  it('turns two-factor on: password, scan, code', async () => {
    renderTab('two-factor')
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on two-factor' }))
    fireEvent.change(screen.getByLabelText('Your password'), { target: { value: 'pass1234' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(auth.enable).toHaveBeenCalledWith({ password: 'pass1234' }))
    expect(await screen.findByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Backup codes' })).getAllByRole('listitem')).toHaveLength(2)
    const turnOn = screen.getByRole('button', { name: 'Turn on' })
    expect(turnOn).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Code from your app'), { target: { value: '123 456' } })
    expect(turnOn).toBeEnabled()
    fireEvent.click(turnOn)
    await waitFor(() => expect(auth.verifyTotp).toHaveBeenCalledWith({ code: '123456' }))
    expect(await screen.findByText('Two-factor sign-in is on.')).toBeInTheDocument()
    expect(auth.refetch).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Turn off two-factor' })).toBeInTheDocument()
  })

  it('turns two-factor off with the password', async () => {
    auth.user = { ...auth.user, twoFactorEnabled: true }
    renderTab('two-factor')
    fireEvent.click(await screen.findByRole('button', { name: 'Turn off two-factor' }))
    fireEvent.change(screen.getByLabelText('Your password'), { target: { value: 'pass1234' } })
    fireEvent.click(screen.getByRole('button', { name: 'Turn it off' }))
    await waitFor(() => expect(auth.disable).toHaveBeenCalledWith({ password: 'pass1234' }))
    expect(await screen.findByText('Two-factor sign-in is off.')).toBeInTheDocument()
  })

  it('sends a player without a password to the Password tab', async () => {
    providers = { providers: ['discord'], hasPassword: false, availableProviders: [] }
    renderTab('two-factor')
    fireEvent.click(await screen.findByRole('button', { name: 'Go to the Password tab' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/account?tab=password')
  })
})

describe('Passkeys tab', () => {
  it('lists, renames and removes a passkey (asking first)', async () => {
    auth.listPasskeys.mockResolvedValue({ data: [{ id: 'pk1', name: 'YubiKey', createdAt: '2026-11-02T08:30:00Z' }] })
    renderTab('passkeys')
    expect(await screen.findByText('YubiKey')).toBeInTheDocument()
    expect(screen.getByText(/^Added 2 Nov 2026, \d{1,2}:30 [ap]m$/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Rename' }))
    fireEvent.change(screen.getByLabelText('Passkey name'), { target: { value: 'Desk key' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(auth.updatePasskey).toHaveBeenCalledWith({ id: 'pk1', name: 'Desk key' }))

    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }))
    const dialog = await screen.findByRole('dialog', { name: 'Remove this passkey?' })
    expect(dialog).toHaveTextContent('You won’t be able to sign in with YubiKey any more.')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove passkey' }))
    await waitFor(() => expect(auth.deletePasskey).toHaveBeenCalledWith({ id: 'pk1' }))
  })

  it('adds a passkey with a name', async () => {
    renderTab('passkeys')
    expect(await screen.findByText('You haven’t added a passkey yet.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add a passkey' }))
    fireEvent.change(screen.getByLabelText('Name (optional)'), { target: { value: 'Laptop' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(auth.addPasskey).toHaveBeenCalledWith({ name: 'Laptop' }))
    expect(await screen.findByText('Your passkey is added.')).toBeInTheDocument()
  })

  it('shows a failed list with Try again', async () => {
    auth.listPasskeys.mockResolvedValueOnce({ error: { message: 'Nope' } })
    renderTab('passkeys')
    expect(await screen.findByText('Your passkeys didn’t load')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByText('You haven’t added a passkey yet.')).toBeInTheDocument()
  })
})

describe('Sessions tab', () => {
  const sessions = [
    { id: 's2', token: 'tok-phone', userAgent: IPHONE, expiresAt: '2099-06-01T00:00:00Z' },
    { id: 's1', token: 'tok-here', userAgent: CHROME, expiresAt: '2099-12-31T00:00:00Z' },
    { id: 's3', token: 'tok-old', userAgent: CHROME, expiresAt: '2001-01-01T00:00:00Z' },
  ]

  it('lists live devices, this one first, and signs another out in one click', async () => {
    auth.listSessions.mockResolvedValue({ data: sessions })
    renderTab('sessions')
    const list = await screen.findByRole('list', { name: 'Signed-in devices' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Chrome on Windows')
    expect(items[0]).toHaveTextContent('This device')
    expect(items[1]).toHaveTextContent('Safari on iOS')
    fireEvent.click(within(items[1]).getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(auth.revokeSession).toHaveBeenCalledWith({ token: 'tok-phone' }))
    expect(await screen.findByText('Safari on iOS is signed out.')).toBeInTheDocument()
    expect(auth.signOut).not.toHaveBeenCalled()
  })

  it('asks before signing out this device, then goes to sign in', async () => {
    auth.listSessions.mockResolvedValue({ data: sessions })
    renderTab('sessions')
    const list = await screen.findByRole('list', { name: 'Signed-in devices' })
    fireEvent.click(within(within(list).getAllByRole('listitem')[0]).getByRole('button', { name: 'Sign out' }))
    const dialog = await screen.findByRole('dialog', { name: 'Sign out of this device?' })
    expect(auth.revokeSession).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(auth.revokeSession).toHaveBeenCalledWith({ token: 'tok-here' }))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/login'))
    expect(auth.signOut).toHaveBeenCalled()
  })

  it('asks before signing out everywhere', async () => {
    auth.listSessions.mockResolvedValue({ data: sessions })
    renderTab('sessions')
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out everywhere' }))
    const dialog = await screen.findByRole('dialog', { name: 'Sign out of every device?' })
    expect(dialog).toHaveTextContent('This signs you out of 2 devices, this one included.')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sign out everywhere' }))
    await waitFor(() => expect(auth.revokeSessions).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/login'))
  })

  it('says when signing a device out fails', async () => {
    auth.listSessions.mockResolvedValue({ data: sessions })
    auth.revokeSession.mockResolvedValueOnce({ error: { message: 'Session not found' } })
    renderTab('sessions')
    const list = await screen.findByRole('list', { name: 'Signed-in devices' })
    fireEvent.click(within(within(list).getAllByRole('listitem')[1]).getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Session not found')
  })

  it('shows a failed list with Try again, not "no sessions"', async () => {
    auth.listSessions.mockResolvedValueOnce({ error: { message: 'Down' } }).mockResolvedValue({ data: sessions })
    renderTab('sessions')
    expect(await screen.findByText('Your sessions didn’t load')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByRole('list', { name: 'Signed-in devices' })).toBeInTheDocument()
  })
})
