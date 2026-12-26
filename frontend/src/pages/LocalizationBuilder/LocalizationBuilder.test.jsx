import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import LocalizationBuilder from './index'
import LocalizationSignedOut from './LocalizationSignedOut'

const api = vi.hoisted(() => ({
  config: {},
  configState: null,
  order: null,
  saveShipOrder: vi.fn(),
  saveConfig: vi.fn(),
  refetch: () => {},
}))

vi.mock('../../hooks/useAPI', () => ({
  useLocalizationPreview: () => ({ data: { totalCount: 739, personalCount: 412, packOverrideCount: 327, overrides: [] }, loading: false }),
  useLocalizationConfig: () => ({ ...(api.configState ?? { data: api.config, loading: false }), refetch: api.refetch }),
  saveLocalizationConfig: (...a) => api.saveConfig(...a),
  useLocalizationShipOrder: () => ({ data: api.order, loading: false, error: null, refetch: api.refetch }),
  saveLocalizationShipOrder: (...a) => api.saveShipOrder(...a),
  useFleet: () => ({ data: [{ vehicle_id: 9, vehicle_name: 'Pisces', custom_name: null }] }),
  useShips: () => ({ data: [] }),
  useStatus: () => ({ data: { features: {} } }),
  useRsiAccounts: () => ({ data: { accounts: [] } }),
}))
vi.mock('./WhatsChangedBanner', () => ({ default: () => null }))

const ORDER = {
  items: [
    { vehicle_id: 1, vehicle_name: 'Carrack', custom_label: 'Jean-Luc', sort_position: 1 },
    { vehicle_id: 2, vehicle_name: 'Idris', custom_label: null, sort_position: 2 },
    { vehicle_id: 3, vehicle_name: 'Gladius', custom_label: null, sort_position: 3 },
  ],
}

let packsResponse
function renderAt(search = '') {
  return render(
    <MemoryRouter initialEntries={[`/localization${search}`]}>
      <LocalizationBuilder />
    </MemoryRouter>,
  )
}

// jsdom does not open <details> on a click; open it as the browser would.
function openDisclosure(text) {
  const details = screen.getByText(text).closest('details')
  details.open = true
  fireEvent(details, new Event('toggle'))
}

const orderNames = () => within(screen.getByRole('list', { name: 'Your ship order' }))
  .getAllByRole('listitem').map((li) => li.textContent)

describe('LocalizationBuilder', () => {
  beforeEach(() => {
    api.config = { asopEnabled: true, labelsVehicleComponents: true, enhanceContractRep: true }
    api.configState = null
    api.order = structuredClone(ORDER)
    api.saveShipOrder = vi.fn().mockResolvedValue({})
    api.saveConfig = vi.fn().mockResolvedValue({})
    packsResponse = { ok: true, json: async () => ({ packs: [] }) }
    vi.stubGlobal('fetch', vi.fn((url) => (String(url).includes('overlay-packs') ? Promise.resolve(packsResponse) : Promise.resolve({ ok: true, json: async () => ({}) }))))
  })

  it('says what the file holds, in words', async () => {
    renderAt()
    const file = screen.getByRole('region', { name: 'Your file' })
    expect(within(file).getByText('3 ships in your order at the ASOP terminal')).toBeInTheDocument()
    expect(within(file).getByText('Labels on ship components')).toBeInTheDocument()
    expect(within(file).getByText('Contract reputation')).toBeInTheDocument()
    expect(within(file).getByRole('button', { name: /download global\.ini/i })).toBeEnabled()
  })

  it('explains an empty file and keeps Download off', () => {
    api.config = {}
    renderAt()
    expect(screen.getByText(/Nothing is switched on yet/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /download global\.ini/i })).toBeDisabled()
  })

  it('moves ships with Move up and Move down, and saves that order', async () => {
    renderAt()
    expect(screen.getByRole('button', { name: 'Move Carrack up' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Move Gladius up' }))
    expect(orderNames().map((t) => t.match(/Carrack|Idris|Gladius/)[0])).toEqual(['Carrack', 'Gladius', 'Idris'])
    fireEvent.click(screen.getByRole('button', { name: 'Move Carrack down' }))
    expect(orderNames().map((t) => t.match(/Carrack|Idris|Gladius/)[0])).toEqual(['Gladius', 'Carrack', 'Idris'])

    fireEvent.click(screen.getAllByRole('button', { name: /^Save/ })[0])
    await waitFor(() => expect(api.saveShipOrder).toHaveBeenCalled())
    expect(api.saveShipOrder.mock.calls[0][0].map((s) => [s.vehicleId, s.sortPosition])).toEqual([[3, 1], [1, 2], [2, 3]])
  })

  it('shows a Remove button on every ship, not only on hover', () => {
    renderAt()
    expect(screen.getByRole('button', { name: 'Remove Carrack' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Remove Idris' }))
    expect(orderNames()).toHaveLength(2)
    expect(screen.getByText('2 ships in your order at the ASOP terminal')).toBeInTheDocument()
  })

  it('adds a fleet ship to the order', () => {
    renderAt()
    openDisclosure('Add ships from your fleet')
    fireEvent.click(screen.getByRole('button', { name: /Add Pisces/ }))
    expect(orderNames().at(-1)).toMatch('Pisces')
  })

  it('keeps the section in the address', () => {
    renderAt('?section=enhancements')
    expect(screen.getByRole('tab', { name: 'Enhancements', selected: true })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Contract reputation' })).toHaveAttribute('aria-checked', 'true')
  })

  it('moves a label fact with its Move buttons', () => {
    renderAt('?section=labels')
    openDisclosure('Choose the facts')
    const facts = screen.getByRole('list', { name: 'Facts in the label' })
    const before = within(facts).getAllByRole('listitem').map((li) => li.textContent)
    fireEvent.click(within(facts).getAllByRole('button', { name: /down$/ })[0])
    const after = within(facts).getAllByRole('listitem').map((li) => li.textContent)
    expect(after[0]).toBe(before[1])
    expect(after[1]).toBe(before[0])
  })

  it('shows a plain empty state when there are no community packs', async () => {
    renderAt('?section=packs')
    expect(await screen.findByText('No community packs yet')).toBeInTheDocument()
    expect(screen.getByLabelText('Link to the pack')).toBeInTheDocument()
    expect(screen.queryByText(/planned/i)).not.toBeInTheDocument()
  })

  it('offers a retry when the packs fail to load', async () => {
    packsResponse = { ok: false, status: 500, json: async () => ({}) }
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderAt('?section=packs')
    expect(await screen.findByText('The community packs didn’t load')).toBeInTheDocument()
    packsResponse = { ok: true, json: async () => ({ packs: [{ name: 'p1', label: 'Pack One', keyCount: 12 }] }) }
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('switch', { name: 'Pack One' })).toBeInTheDocument()
    err.mockRestore()
  })

  it('shows an error with retry when the settings fail to load', () => {
    api.configState = { data: null, loading: false, error: new Error('500') }
    renderAt()
    expect(screen.getByText('Your localization settings didn’t load')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

describe('LocalizationSignedOut', () => {
  it('explains the page and offers sign in', () => {
    render(<MemoryRouter><LocalizationSignedOut /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'Localization builder' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('list', { name: 'What you get' })).toBeInTheDocument()
  })
})
