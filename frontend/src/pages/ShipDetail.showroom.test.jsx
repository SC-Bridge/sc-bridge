import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import ShipDetail from './ShipDetail'
import LegacyPage from '../shell/LegacyPage'

// Ship detail as a Showroom page (UX overhaul plan 16, first half: the frame,
// Overview, Performance and Interior).

const { state, empty } = vi.hoisted(() => ({
  state: {},
  empty: () => ({ data: null, loading: false, error: null, errorStatus: null, refetch: () => {} }),
}))

vi.mock('../hooks/useAPI', () => ({
  useShip: () => state.ship,
  useShipLoadout: () => ({ data: [], loading: false, error: null, refetch: () => {} }),
  useShipPaints: () => ({ data: [], loading: false, error: null, refetch: () => {} }),
  useShipSalvage: () => ({ data: { variants: [] }, loading: false, error: null, refetch: () => {} }),
  useWeaponRacks: () => state.racks,
  useSuitLockers: () => state.lockers,
  useFleet: () => ({ data: [] }),
  useFleetEntryUpgrades: () => ({ data: null, loading: false }),
  useShipModules: () => ({ data: [] }),
  useOwnedModules: empty,
  useOwnedPaints: empty,
  useStatus: () => ({ data: { features: {} } }),
  useRsiAccounts: empty,
}))

vi.mock('../lib/auth-client', () => ({ useSession: () => ({ data: null }) }))

vi.mock('../hooks/useRenderVariants', () => ({
  useRenderVariants: () => ({
    variants: [{ variant: '', view: 'iso', hash: 'r0', width: 2048, height: 1024, name: null }],
    model: null,
    loading: false,
    error: null,
  }),
}))

const CARRACK = {
  slug: 'anvl-carrack',
  name: 'Anvil Carrack',
  class_name: 'ANVL_Carrack',
  manufacturer_name: 'Anvil Aerospace',
  size_label: 'large',
  focus: 'Expedition',
  classification: 'exploration',
  production_status: 'flight_ready',
  crew_min: 4,
  crew_max: 6,
  cargo: 456,
  speed_scm: 175,
  speed_max: 1060,
  pledge_price: 600,
  pledge_url: 'https://robertsspaceindustries.com/pledge/ships/carrack/Carrack',
  price_auec: null,
  length: 126.5,
  beam: 76.5,
  height: 30,
  mass: null,
  angular_velocity_pitch: 60,
  angular_velocity_yaw: 200,
  angular_velocity_roll: 60,
  claim_time: 24,
  description: 'An exploration ship.\\nBuilt for the long haul.',
  render: { hash: 'carrack1', width: 2048, height: 1112, view: 'iso' },
}

beforeEach(() => {
  state.ship = { data: CARRACK, loading: false, error: null, errorStatus: null, refetch: vi.fn() }
  state.racks = { data: [], loading: false }
  state.lockers = { data: [], loading: false }
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

function Probe() {
  const loc = useLocation()
  return <p data-testid="location">{loc.pathname + loc.search}</p>
}

function renderAt(path = '/ships/anvl-carrack') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="/ships/:slug" element={<><ShipDetail /><Probe /></>} /></Routes>
    </MemoryRouter>,
  )
}
const location = () => screen.getByTestId('location').textContent

describe('above the fold', () => {
  it('shows the render, name, maker and the numbers that matter', () => {
    renderAt()
    expect(screen.getByRole('heading', { level: 1, name: 'Anvil Carrack' })).toBeInTheDocument()
    expect(screen.getByText('Anvil Aerospace')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Anvil Carrack' })).toHaveAttribute('src', 'https://renders.scbridge.app/carrack1/2048.webp')
    const summary = screen.getByRole('region', { name: 'Ship summary' })
    const terms = within(summary).getAllByRole('term').map((t) => t.textContent)
    expect(terms).toEqual(expect.arrayContaining(['Cargo', 'SCM speed', 'Crew', 'Pledge']))
    const values = within(summary).getAllByRole('definition').map((d) => d.textContent)
    expect(values).toEqual(expect.arrayContaining(['456 SCU', '175 m/s', '4–6', '$600']))
  })

  it('has a breadcrumb back to the Ship Database', () => {
    renderAt()
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Ship Database' })).toHaveAttribute('href', '/ships')
  })

  it('says the size and status in words, not data keys', () => {
    renderAt()
    expect(screen.getByText('Large')).toBeInTheDocument()
    expect(screen.getAllByText('Flight ready').length).toBeGreaterThan(0)
    expect(screen.queryByText('flight_ready')).toBeNull()
  })
})

describe('related links', () => {
  it("links to the ship's paints, its loadout and where to buy it", () => {
    renderAt()
    const related = screen.getByRole('navigation', { name: 'Related' })
    expect(within(related).getByRole('link', { name: /Paints/ })).toHaveAttribute('href', '/paints?ship=anvl-carrack')
    expect(within(related).getByRole('link', { name: /Loadout/ })).toHaveAttribute('href', '/loadout/anvl-carrack')
    const rsi = within(related).getByRole('link', { name: /RSI pledge store/ })
    expect(rsi).toHaveAttribute('href', CARRACK.pledge_url)
    expect(rsi).toHaveAttribute('target', '_blank')
    expect(within(related).queryByRole('link', { name: /in-game ship shops/i })).toBeNull()
  })

  it('links to the in-game ship shops when the ship sells for aUEC', () => {
    state.ship.data = { ...CARRACK, price_auec: 26000000 }
    renderAt()
    const related = screen.getByRole('navigation', { name: 'Related' })
    expect(within(related).getByRole('link', { name: /in-game ship shops/i })).toHaveAttribute('href', '/shops?type=ships')
  })

  it('leaves out an RSI link that is not https', () => {
    state.ship.data = { ...CARRACK, pledge_url: 'javascript:alert(1)' }
    renderAt()
    expect(screen.queryByRole('link', { name: /RSI pledge store/ })).toBeNull()
  })
})

describe('large view and 3D', () => {
  it('opens the large view from a button', async () => {
    const user = userEvent.setup()
    renderAt()
    await user.click(screen.getByRole('button', { name: 'Open large view' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('opens the large view from a ?render= link', () => {
    renderAt('/ships/anvl-carrack?render=')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('offers no large view without a render', () => {
    state.ship.data = { ...CARRACK, render: null }
    renderAt()
    expect(screen.queryByRole('button', { name: 'Open large view' })).toBeNull()
  })
})

describe('states', () => {
  it('says the ship is not found and links back, for an unknown slug', () => {
    state.ship = { data: null, loading: false, error: 'Not found', errorStatus: 404, refetch: vi.fn() }
    renderAt('/ships/no-such-ship')
    expect(screen.getByRole('heading', { name: 'Ship not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ship Database' })).toHaveAttribute('href', '/ships')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('shows a retry, not the raw error, when the request fails', async () => {
    const user = userEvent.setup()
    state.ship = { data: null, loading: false, error: 'Internal Server Error', errorStatus: 500, refetch: vi.fn() }
    renderAt()
    const alert = screen.getByRole('alert')
    expect(alert.textContent).not.toContain('Internal Server Error')
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(state.ship.refetch).toHaveBeenCalled()
  })

  it('shows a detail-shaped skeleton while loading', () => {
    state.ship = { data: null, loading: true, error: null, errorStatus: null, refetch: vi.fn() }
    renderAt()
    expect(screen.getByRole('status')).toHaveAttribute('data-shape', 'detail')
  })
})

describe('tabs', () => {
  const tabNames = ['Overview', 'Components', 'Weapons', 'Interior', 'Performance', 'Paints', 'Salvage']

  it('has the seven tabs, Overview first', () => {
    renderAt()
    const tabs = within(screen.getByRole('tablist', { name: 'Ship details' })).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(tabNames)
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
  })

  it('opens the tab named in the address and keeps a change in it', async () => {
    const user = userEvent.setup()
    renderAt('/ships/anvl-carrack?tab=performance')
    expect(screen.getByRole('tab', { name: 'Performance' })).toHaveAttribute('aria-selected', 'true')
    await user.click(screen.getByRole('tab', { name: 'Interior' }))
    expect(location()).toBe('/ships/anvl-carrack?tab=interior')
    await user.click(screen.getByRole('tab', { name: 'Overview' }))
    expect(location()).toBe('/ships/anvl-carrack')
  })

  it('falls back to Overview for an unknown tab', () => {
    renderAt('/ships/anvl-carrack?tab=nonsense')
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
  })
})

describe('overview', () => {
  it('lists the ship data, leaving out what the ship does not have', () => {
    renderAt()
    const panel = screen.getByRole('tabpanel')
    expect(within(panel).getByText('Dimensions (L × B × H)')).toBeInTheDocument()
    expect(within(panel).getByText('126.5 × 76.5 × 30 m')).toBeInTheDocument()
    expect(within(panel).queryByText('Mass')).toBeNull()
    expect(panel.textContent).not.toMatch(/undefined|NaN|null/)
  })

  it('keeps the description line breaks', () => {
    renderAt()
    expect(screen.getByText(/An exploration ship\.\s+Built for the long haul\./)).toBeInTheDocument()
  })
})

describe('performance', () => {
  it('groups speed, manoeuvring and claim facts', () => {
    renderAt('/ships/anvl-carrack?tab=performance')
    const panel = screen.getByRole('tabpanel')
    expect(within(panel).getByRole('heading', { name: 'Speed' })).toBeInTheDocument()
    expect(within(panel).getByText('60 / 200 / 60 °/s')).toBeInTheDocument()
    expect(within(panel).getByText('24 min')).toBeInTheDocument()
  })

  it('says so when there is no performance data', () => {
    state.ship.data = { slug: 'x', name: 'X', render: null }
    renderAt('/ships/x?tab=performance')
    expect(screen.getByRole('heading', { name: 'No performance data yet' })).toBeInTheDocument()
  })
})

describe('interior', () => {
  it('lists weapon racks and suit lockers', () => {
    state.racks = { data: [{ id: 1, vehicle_slug: 'anvl-carrack', rack_label: 'Armory rack', total_ports: 6, rifle_ports: 4, pistol_ports: 2, min_size: 0, max_size: 4 }], loading: false }
    state.lockers = { data: [{ id: 1, vehicle_slug: 'anvl-carrack', locker_label: 'Crew locker' }, { id: 2, vehicle_slug: 'other', locker_label: 'Not ours' }], loading: false }
    renderAt('/ships/anvl-carrack?tab=interior')
    const panel = screen.getByRole('tabpanel')
    expect(within(panel).getByText('Armory rack')).toBeInTheDocument()
    expect(within(panel).getByText('Crew locker')).toBeInTheDocument()
    expect(within(panel).queryByText('Not ours')).toBeNull()
  })

  it('says so when there is no interior data', () => {
    state.ship.data = { ...CARRACK, cargo: null, vehicle_inventory: null }
    renderAt('/ships/anvl-carrack?tab=interior')
    expect(screen.getByRole('heading', { name: 'No interior data yet' })).toBeInTheDocument()
  })
})

describe('Showroom frame', () => {
  it('renders ship detail outside the legacy navy wrapper', () => {
    render(<MemoryRouter initialEntries={['/ships/anvl-carrack']}><LegacyPage><p>New</p></LegacyPage></MemoryRouter>)
    expect(screen.getByText('New').closest('.legacy-page')).toBeNull()
  })

  it('lists the rebuilt files in the style guard', () => {
    const listed = JSON.parse(readFileSync(resolve(process.cwd(), 'src/ui/rebuilt-files.json'), 'utf8'))
    for (const f of [
      'src/pages/ShipDetail.jsx', 'src/ui/FactList.jsx', 'src/pages/Ships/HullPanel.jsx',
      'src/pages/Ships/StorageBreakdown.jsx', 'src/components/PersonalInventoryTile.jsx',
    ]) expect(listed).toContain(f)
  })
})
