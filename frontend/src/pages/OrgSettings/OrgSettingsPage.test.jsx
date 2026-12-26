import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import OrgSettings from './index'
import OrgSettingsSignedOut from './OrgSettingsSignedOut'

const api = vi.hoisted(() => ({
  org: null,
  error: null,
  status: null,
  refetch: vi.fn(),
  update: vi.fn(),
  sync: vi.fn(),
  remove: vi.fn(),
}))

vi.mock('../../hooks/useAPI', () => ({
  useOrgProfile: () => ({ data: api.org, loading: false, error: api.error, errorStatus: api.status, refetch: api.refetch }),
  updateOrgSettings: (...a) => api.update(...a),
  syncOrgFromRsi: (...a) => api.sync(...a),
  deleteOrg: (...a) => api.remove(...a),
}))

const ORG = {
  name: 'Nerdz Fleet', slug: 'nerdz-fleet', callerRole: 'owner', rsiSid: 'NERDZ', verified_at: '2026-03-14 08:00:00',
  description: 'We fly.', homepage: 'https://example.com', discord: null, twitch: null, youtube: null,
  last_synced_at: null,
}

const renderPage = () => render(
  <MemoryRouter initialEntries={['/orgs/nerdz-fleet/settings']}>
    <Routes>
      <Route path="/orgs/:slug/settings" element={<OrgSettings />} />
      <Route path="/orgs" element={<p>Orgs list</p>} />
    </Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  api.org = { ...ORG }
  api.error = null
  api.status = null
  api.refetch.mockReset()
  api.update.mockReset()
  api.sync.mockReset()
  api.remove.mockReset()
})

describe('Org settings', () => {
  it('shows the org details in labelled boxes with Save off until something changes', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Org settings' })).toBeInTheDocument()
    expect(screen.getByLabelText('Description')).toHaveValue('We fly.')
    expect(screen.getByLabelText('Website')).toHaveValue('https://example.com')
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()
  })

  it('saves the changes and confirms them', async () => {
    api.update.mockResolvedValue({ ok: true })
    renderPage()
    fireEvent.change(screen.getByLabelText('Discord invite'), { target: { value: 'https://discord.gg/nerdz' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Changes saved.')
    expect(api.update).toHaveBeenCalledWith('nerdz-fleet', {
      description: 'We fly.', homepage: 'https://example.com', discord: 'https://discord.gg/nerdz', twitch: null, youtube: null,
    })
    expect(api.refetch).toHaveBeenCalled()
  })

  it('says what is wrong with a link and does not send it', () => {
    renderPage()
    const box = screen.getByLabelText('Twitch channel')
    fireEvent.change(box, { target: { value: 'twitch.tv/nerdz' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(screen.getByText('Start the address with https://')).toBeInTheDocument()
    expect(box).toHaveAttribute('aria-invalid', 'true')
    expect(api.update).not.toHaveBeenCalled()
  })

  it('says when the save failed', async () => {
    api.update.mockRejectedValue(new Error('Forbidden'))
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderPage()
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'New words' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved: Forbidden')
    err.mockRestore()
  })

  it('syncs from RSI for the owner and confirms it', async () => {
    api.sync.mockResolvedValue({ ok: true })
    renderPage()
    expect(screen.getByText('Not synced from RSI yet.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }))
    expect(await screen.findByText(/Synced from RSI/)).toBeInTheDocument()
    expect(api.sync).toHaveBeenCalledWith('nerdz-fleet')
  })

  it('holds the sync for an hour after the last one', () => {
    api.org = { ...ORG, last_synced_at: new Date(Date.now() - 10 * 60 * 1000).toISOString() }
    renderPage()
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeDisabled()
    expect(screen.getByText(/You can sync again after/)).toBeInTheDocument()
  })

  it('shows an admin the details but not sync or delete', () => {
    api.org = { ...ORG, callerRole: 'admin' }
    renderPage()
    expect(screen.getByLabelText('Description')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sync now' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete this org' })).toBeNull()
  })

  it('tells a member the page is not theirs, with no form', () => {
    api.org = { ...ORG, callerRole: 'member' }
    renderPage()
    expect(screen.getByText("Only the org's owner and admins can change its settings")).toBeInTheDocument()
    expect(screen.queryByLabelText('Description')).toBeNull()
    expect(screen.getByRole('link', { name: 'Back to Nerdz Fleet' })).toHaveAttribute('href', '/orgs/nerdz-fleet')
  })

  it('asks before deleting and needs the org name typed', async () => {
    api.remove.mockResolvedValue({ ok: true })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Delete this org' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete Nerdz Fleet?' })
    const confirm = within(dialog).getByRole('button', { name: 'Delete the org' })
    expect(confirm).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText('Type Nerdz Fleet to confirm'), { target: { value: 'Nerdz Fleet' } })
    fireEvent.click(confirm)
    expect(await screen.findByText('Orgs list')).toBeInTheDocument()
    expect(api.remove).toHaveBeenCalledWith('nerdz-fleet')
  })

  it('says no such org for a 404', () => {
    api.org = null
    api.error = 'Not found'
    api.status = 404
    renderPage()
    expect(screen.getByText('No such org')).toBeInTheDocument()
  })

  it('offers a retry when the org fails to load', () => {
    api.org = null
    api.error = 'boom'
    api.status = 500
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(api.refetch).toHaveBeenCalled()
    err.mockRestore()
  })
})

describe('Org settings signed out', () => {
  it('says what the page is for and offers sign in', () => {
    render(<MemoryRouter><OrgSettingsSignedOut /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1, name: 'Org settings' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
  })
})
