import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Import from './index'
import SyncSection from './SyncSection'
import SyncImportSignedOut from './SyncImportSignedOut'
import LegacyImport from './LegacyImport'

const api = vi.hoisted(() => ({
  sync: null,
  syncStatus: null,
  characters: null,
  refetchSyncStatus: vi.fn(),
  refetchCharacters: vi.fn(),
  deleteSyncData: vi.fn(),
  deleteCharacter: vi.fn(),
  importHangarXplor: vi.fn(),
}))

vi.mock('../../hooks/useAPI', () => ({
  useStatus: () => ({ data: { vehicles: 32, features: { multiAccount: true } }, loading: false, error: null, refetch: vi.fn() }),
  usePreferences: () => ({ data: { sync_consent: '2026-11-01T00:00:00Z' }, loading: false, error: null, refetch: vi.fn() }),
  useUserSyncStatus: () => api.syncStatus,
  useCharacters: () => api.characters,
  setPreferences: vi.fn(),
  deleteSyncData: (...a) => api.deleteSyncData(...a),
  deleteCharacter: (...a) => api.deleteCharacter(...a),
  uploadCharacter: vi.fn(),
  importHangarXplor: (...a) => api.importHangarXplor(...a),
}))

vi.mock('../../hooks/useHangarSync', () => ({
  default: () => api.sync,
  SYNC_CATEGORIES: {
    fleet: { key: 'fleet', label: 'Fleet & Pledges', description: 'Ships and pledges', default: true },
    buyback: { key: 'buyback', label: 'Buy-Back Pledges', description: 'Melted pledges', default: true },
  },
}))

const STATUS = {
  has_data: true,
  fleet_count: 32,
  buyback_count: 7,
  has_profile: true,
  last_synced: '2026-12-20 10:00:00',
  accounts: [
    { id: 1, name: 'Vengeance', color: null, synced_at: '2026-12-20 10:00:00', ship_count: 26, pledge_count: 41, buyback_count: 5 },
    { id: 2, name: 'Alt hangar', color: null, synced_at: null, ship_count: 6, pledge_count: 9, buyback_count: 2 },
  ],
}

const CHARACTERS = [
  { id: 1, name: 'Captain Vance', headshot_key: null, file_size: 4300, created_at: '2026-11-02 09:00:00' },
]

const readySync = (over = {}) => ({
  status: 'ready', extensionVersion: '0.7.0', startSync: vi.fn(), detect: vi.fn(), retry: vi.fn(),
  resolveMapping: vi.fn(), cancelMapping: vi.fn(), ...over,
})

const renderPage = () => render(<MemoryRouter><Import /></MemoryRouter>)

beforeEach(() => {
  api.sync = readySync()
  api.syncStatus = { data: STATUS, loading: false, error: null, refetch: api.refetchSyncStatus }
  api.characters = { data: { characters: CHARACTERS }, loading: false, error: null, refetch: api.refetchCharacters }
  api.refetchSyncStatus.mockClear()
  api.refetchCharacters.mockClear()
  api.deleteSyncData.mockReset()
  api.deleteCharacter.mockReset()
  api.importHangarXplor.mockReset()
})

describe('Sync and import page', () => {
  it('shows the last sync before anything else, then Sync now', () => {
    renderPage()
    const lastSynced = screen.getByText('Last synced', { selector: 'span' })
    const syncNow = screen.getByRole('button', { name: 'Sync now' })
    expect(lastSynced.compareDocumentPosition(syncNow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText('SC Bridge holds 32 ships, 7 buy-back pledges and your RSI profile.')).toBeInTheDocument()
    expect(screen.getByText('SC Bridge Sync 0.7.0 found')).toBeInTheDocument()
  })

  it('lists each RSI account with its own last sync', () => {
    renderPage()
    const table = screen.getByRole('table', { name: 'Sync by RSI account' })
    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(3)
    expect(within(rows[2]).getByText('Never')).toBeInTheDocument()
  })

  it('says so when the hangar has never been synced', () => {
    api.syncStatus = { data: { has_data: false, fleet_count: 0, buyback_count: 0, has_profile: false, last_synced: null, accounts: [] }, loading: false, error: null, refetch: vi.fn() }
    renderPage()
    expect(screen.getByText('You haven’t synced your hangar yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete all synced data' })).not.toBeInTheDocument()
  })

  it('shows an error with a retry when the last sync does not load', () => {
    api.syncStatus = { data: null, loading: false, error: new Error('boom'), refetch: api.refetchSyncStatus }
    renderPage()
    expect(screen.getByText('Your last sync didn’t load')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(api.refetchSyncStatus).toHaveBeenCalled()
    expect(screen.queryByText('boom')).not.toBeInTheDocument()
  })

  it('asks what to sync, then starts the sync with the choices', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }))
    const dialog = await screen.findByRole('dialog', { name: 'What to sync' })
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Buy-Back Pledges' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sync now' }))
    await waitFor(() => expect(api.sync.startSync).toHaveBeenCalledWith({ fleet: true, buyback: false }))
  })

  it('will not start a sync with nothing ticked', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }))
    const dialog = await screen.findByRole('dialog', { name: 'What to sync' })
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Fleet & Pledges' }))
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Buy-Back Pledges' }))
    expect(within(dialog).getByRole('button', { name: 'Sync now' })).toBeDisabled()
  })

  it('shows the install links in the sync section when the extension is missing, and no second copy below', () => {
    api.sync = readySync({ status: 'no-extension' })
    renderPage()
    expect(screen.getByRole('list', { name: 'Install SC Bridge Sync' })).toBeInTheDocument()
    expect(screen.queryByText('Get the extension')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }))
    expect(api.sync.detect).toHaveBeenCalled()
  })

  it('keeps the install links in a closed section when the extension is found', () => {
    renderPage()
    expect(screen.getByText('Get the extension')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Install SC Bridge Sync' })).not.toBeInTheDocument()
  })

  it('offers no Opera download', () => {
    api.sync = readySync({ status: 'no-extension' })
    renderPage()
    expect(screen.queryByText(/Opera/)).not.toBeInTheDocument()
    const zips = screen.getAllByRole('link', { name: 'Download the ZIP for a manual install' })
    expect(zips.map((a) => a.getAttribute('href'))).toEqual([
      expect.stringMatching(/chrome\.zip$/),
      expect.stringMatching(/firefox\.zip$/),
      expect.stringMatching(/edge\.zip$/),
    ])
  })

  it('asks before deleting synced data, then says what was deleted', async () => {
    api.deleteSyncData.mockResolvedValue({ fleet_deleted: 32, buyback_deleted: 7, profile_deleted: true })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Delete all synced data' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete all synced data?' })
    expect(within(dialog).getByText('32 fleet ships')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete all synced data' }))
    expect(await screen.findByText('Deleted 32 ships and 7 buy-back pledges, and your RSI profile.')).toBeInTheDocument()
    expect(api.refetchSyncStatus).toHaveBeenCalled()
  })

  it('lists saved characters and asks before deleting one', async () => {
    api.deleteCharacter.mockResolvedValue({ ok: true })
    renderPage()
    const list = screen.getByRole('list', { name: 'Saved characters' })
    expect(within(list).getByText('Captain Vance')).toBeInTheDocument()
    expect(within(list).getByText(/4\.2 KB/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Delete Captain Vance' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete Captain Vance?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(api.deleteCharacter).toHaveBeenCalledWith(1))
    expect(await screen.findByText('Captain Vance deleted.')).toBeInTheDocument()
  })

  it('shows an error with a retry when characters do not load', () => {
    api.characters = { data: null, loading: false, error: new Error('x'), refetch: api.refetchCharacters }
    renderPage()
    expect(screen.getByText('Your characters didn’t load')).toBeInTheDocument()
  })

  it('opens the add form and refuses a file that is not .chf', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Add a character' }))
    const input = screen.getByLabelText('Character file (.chf)')
    fireEvent.change(input, { target: { files: [new File(['x'], 'notes.txt', { type: 'text/plain' })] } })
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a .chf file')
    fireEvent.change(input, { target: { files: [new File(['x'], 'Vance.chf')] } })
    expect(screen.getByLabelText('Character name')).toHaveValue('Vance')
    expect(screen.getByRole('button', { name: 'Save character' })).toBeEnabled()
  })
})

describe('SyncSection while syncing', () => {
  it('says what the extension is doing and offers to open the RSI hangar', () => {
    const openHangarTab = vi.fn()
    render(<SyncSection sync={{ status: 'collecting', showHangarHint: true, openHangarTab }} onSyncClick={vi.fn()} />)
    expect(screen.getByRole('status')).toHaveTextContent('Reading your hangar on the RSI site')
    fireEvent.click(screen.getByRole('button', { name: 'Open your RSI hangar' }))
    expect(openHangarTab).toHaveBeenCalled()
  })

  it('says what a finished sync brought in', () => {
    render(<SyncSection sync={readySync({ status: 'complete', result: { imported: 32, buyback_count: 7, upgrade_count: 3 } })} onSyncClick={vi.fn()} />)
    expect(screen.getByRole('status')).toHaveTextContent('Synced 32 ships, 7 buy-back pledges, 3 upgrades.')
  })

  it('shows a failed sync with Try again', () => {
    const retry = vi.fn()
    render(<SyncSection sync={readySync({ status: 'error', error: 'RSI timed out', retry })} onSyncClick={vi.fn()} />)
    expect(screen.getByRole('alert')).toHaveTextContent('The sync didn’t finish: RSI timed out')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalled()
  })
})

describe('HangarXplor import', () => {
  const pick = (contents, name = 'export.json') => {
    fireEvent.click(screen.getByText('Import from HangarXplor'))
    const details = screen.getByText('Import from HangarXplor').closest('details')
    details.open = true
    fireEvent(details, new Event('toggle'))
    const file = new File([contents], name, { type: 'application/json' })
    fireEvent.change(screen.getByLabelText('HangarXplor export (.json)'), { target: { files: [file] } })
  }

  it('shows what the file holds before importing it', async () => {
    api.importHangarXplor.mockResolvedValue({ imported: 2, total: 2 })
    render(<LegacyImport />)
    pick(JSON.stringify([{ name: 'Arrow', lti: true }, { name: 'Gladius', warbond: true }]))
    expect(await screen.findByRole('button', { name: 'Import 2 ships' })).toBeInTheDocument()
    expect(screen.getByText('Lifetime insurance')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Import 2 ships' }))
    expect(await screen.findByText('Imported 2 of 2 entries.')).toBeInTheDocument()
  })

  it('explains a file that is not JSON', async () => {
    render(<LegacyImport />)
    pick('not json')
    expect(await screen.findByRole('alert')).toHaveTextContent('isn’t valid JSON')
  })
})

describe('Sync and import signed out', () => {
  it('explains the page and offers sign in, with no empty panels', () => {
    render(<MemoryRouter><SyncImportSignedOut /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1, name: 'Sync and import' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/register')
    expect(screen.getByRole('list', { name: 'What you get' }).children.length).toBeGreaterThan(2)
  })
})
