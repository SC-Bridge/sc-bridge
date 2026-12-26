import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Orgs from './index'
import OrgsSignedOut from './OrgsSignedOut'

const api = vi.hoisted(() => ({
  data: null,
  error: null,
  refetch: vi.fn(),
  setPrimary: vi.fn(),
  generate: vi.fn(),
  check: vi.fn(),
}))

vi.mock('../../hooks/useAPI', () => ({
  useUserOrgs: () => ({ data: api.data, loading: false, error: api.error, refetch: api.refetch }),
  setPrimaryOrg: (...a) => api.setPrimary(...a),
  generateOrgVerification: (...a) => api.generate(...a),
  checkOrgVerification: (...a) => api.check(...a),
  useOrgVerificationStatus: () => ({ data: null }),
}))

const ORGS = [
  { id: 'o1', name: 'Nerdz Fleet', slug: 'nerdz-fleet', role: 'owner', memberCount: 3, rsi_model: 'Corporation', rsiSid: 'NERDZ', verified_at: 'x' },
  { id: 'o2', name: 'Test Squadron', slug: 'test', role: 'member', memberCount: 1 },
]

const renderPage = () => render(<MemoryRouter><Orgs /></MemoryRouter>)

beforeEach(() => {
  api.data = { orgs: ORGS, primaryOrgId: 'o1' }
  api.error = null
  api.refetch.mockReset()
  api.setPrimary.mockReset()
})

describe('Your orgs', () => {
  it('lists each org with its role and a link to its page', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Your orgs' })).toBeInTheDocument()
    const rows = within(screen.getByRole('list', { name: 'Your orgs' })).getAllByRole('listitem')
    expect(within(rows[0]).getByRole('link', { name: 'Nerdz Fleet' })).toHaveAttribute('href', '/orgs/nerdz-fleet')
    expect(rows[0]).toHaveTextContent('Owner')
    expect(rows[0]).toHaveTextContent('Verified on RSI')
    expect(rows[0]).toHaveTextContent('Primary org')
    expect(rows[0]).toHaveTextContent('3 members, Corporation')
  })

  it('makes an org the primary one with a named button', async () => {
    api.setPrimary.mockResolvedValue({ ok: true })
    renderPage()
    expect(screen.queryByRole('button', { name: 'Make primary org: Nerdz Fleet' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Make primary org: Test Squadron' }))
    await waitFor(() => expect(api.refetch).toHaveBeenCalled())
    expect(api.setPrimary).toHaveBeenCalledWith('o2')
  })

  it('says so when the primary org could not be changed', async () => {
    api.setPrimary.mockRejectedValue(new Error('no'))
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Make primary org: Test Squadron' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Your primary org was not changed.')
    err.mockRestore()
  })

  it('explains how to join when the player is in no org', () => {
    api.data = { orgs: [], primaryOrgId: null }
    renderPage()
    expect(screen.getByText("You're not in an org yet")).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sync your RSI profile' })).toHaveAttribute('href', '/account')
    expect(screen.getByRole('button', { name: 'Create an org' })).toBeInTheDocument()
  })

  it('offers a retry when the list fails', () => {
    api.data = null
    api.error = 'boom'
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(api.refetch).toHaveBeenCalled()
    err.mockRestore()
  })
})

describe('Create an org', () => {
  it('makes a key for the SID, then checks the charter', async () => {
    api.generate.mockResolvedValue({ verification_key: 'SCB-KEY-123' })
    api.check.mockResolvedValue({ verified: false, message: 'Key not found in the charter yet.' })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Create an org' }))
    const dialog = await screen.findByRole('dialog', { name: 'Create an org' })
    fireEvent.change(within(dialog).getByLabelText("The org's RSI SID"), { target: { value: 'ex ls' } })
    expect(within(dialog).getByLabelText("The org's RSI SID")).toHaveValue('EXLS')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make a key' }))
    expect(await within(dialog).findByText('SCB-KEY-123')).toBeInTheDocument()
    expect(api.generate).toHaveBeenCalledWith('EXLS')
    expect(within(dialog).getByRole('link', { name: 'EXLS on RSI' })).toHaveAttribute('href', 'https://robertsspaceindustries.com/en/orgs/EXLS')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Check the charter' }))
    expect(await within(dialog).findByRole('status')).toHaveTextContent('Key not found in the charter yet.')
  })
})

describe('Orgs signed out', () => {
  it('says what orgs do and offers sign in', () => {
    render(<MemoryRouter><OrgsSignedOut /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1, name: 'Orgs' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/register')
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(2)
  })
})
