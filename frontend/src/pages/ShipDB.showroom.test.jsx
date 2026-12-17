import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom'
import ShipDB, { SalvageableRedirect } from './ShipDB'
import LegacyPage from '../shell/LegacyPage'

// Ship Database as a Showroom page (UX overhaul plan 15).

const ship = (slug, over = {}) => ({
  slug,
  name: slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
  manufacturer_name: 'Aegis Dynamics',
  size_label: 'Small',
  classification: 'combat',
  production_status: 'flight_ready',
  focus: 'Fighter',
  crew_min: 1,
  crew_max: 1,
  cargo: 0,
  render: { hash: `h-${slug}` },
  ...over,
})

const SHIPS = [
  ship('anvil-carrack', { manufacturer_name: 'Anvil Aerospace', size_label: 'Large', classification: 'exploration', cargo: 456, crew_min: 4, crew_max: 6, pledge_price: 600 }),
  ship('aegis-gladius'),
  ship('drake-cutlass-black', { manufacturer_name: 'Drake Interplanetary', size_label: 'Medium', classification: 'multi_role', cargo: 46 }),
  ship('rsi-polaris', { manufacturer_name: 'Roberts Space Industries', size_label: 'Capital', production_status: 'in_production', render: null }),
]

const SALVAGE = [
  { slug: 'drake-cutlass-black', name: 'Drake Cutlass Black', variant_types: 'derelict,boarded' },
  { slug: 'anvil-carrack', name: 'Anvil Carrack', variant_types: 'boarded' },
]

let shipsResult
let salvageResult
const salvageCalls = []

vi.mock('../hooks/useAPI', () => ({
  useShips: () => shipsResult,
  useSalvageableShips: (opts) => {
    salvageCalls.push(opts)
    return opts?.skip ? { data: null, loading: false, error: null, refetch: () => {} } : salvageResult
  },
}))

beforeEach(() => {
  shipsResult = { data: SHIPS, loading: false, error: null, refetch: vi.fn() }
  salvageResult = { data: SALVAGE, loading: false, error: null, refetch: vi.fn() }
  salvageCalls.length = 0
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

function Probe() {
  const loc = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <p data-testid="location">{loc.pathname + loc.search}</p>
      <button type="button" onClick={() => navigate(-1)}>Back</button>
    </>
  )
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/ships" element={<><ShipDB /><Probe /></>} />
        <Route path="/salvageable" element={<SalvageableRedirect />} />
      </Routes>
    </MemoryRouter>,
  )
}

const location = () => screen.getByTestId('location').textContent
const list = () => screen.getByRole('list', { name: 'Ships' })
const shipNames = () => within(list()).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)

describe('page', () => {
  it('opens with the heading and the number of ships', () => {
    renderAt('/ships')
    expect(screen.getByRole('heading', { level: 1, name: 'Ship Database' })).toBeInTheDocument()
    expect(within(screen.getByRole('banner')).getByText(/4 ships/)).toBeInTheDocument()
  })

  it("opens on one featured ship in a large stage, linked to its page", () => {
    renderAt('/ships')
    const featured = screen.getByRole('region', { name: /featured ship/i })
    const link = within(featured).getByRole('link')
    const img = within(featured).getByRole('img')
    expect(img.getAttribute('src')).toMatch(/^https:\/\/renders\.scbridge\.app\/h-[a-z-]+\/2048\.webp$/)
    expect(link.getAttribute('href')).toBe(`/ships/${img.getAttribute('src').split('/')[3].slice(2)}`)
    expect(within(featured).getByRole('heading', { level: 2 }).textContent).toBe(img.getAttribute('alt'))
  })

  it('never features a ship without a render or not yet flight ready', () => {
    renderAt('/ships')
    const featured = screen.getByRole('region', { name: /featured ship/i })
    expect(within(featured).queryByText('Rsi Polaris')).toBeNull()
  })

  it('hides the featured ship while searching or filtering, so results come first', () => {
    renderAt('/ships?q=cut')
    expect(screen.queryByRole('region', { name: /featured ship/i })).toBeNull()
    expect(shipNames()).toEqual(['Drake Cutlass Black'])
  })

  it('lists every ship after the featured one', () => {
    renderAt('/ships')
    expect(shipNames()).toEqual(['Aegis Gladius', 'Anvil Carrack', 'Drake Cutlass Black', 'Rsi Polaris'])
  })

  it('gives each ship its maker and key numbers, never a missing value', () => {
    renderAt('/ships')
    const carrack = within(list()).getByRole('link', { name: /Anvil Carrack/ })
    expect(carrack).toHaveAttribute('href', '/ships/anvil-carrack')
    expect(within(carrack).getByText('Anvil Aerospace')).toBeInTheDocument()
    expect(within(carrack).getByText('456')).toBeInTheDocument()
    expect(list().textContent).not.toMatch(/undefined|NaN|null/)
  })
})

describe('tiles and rows', () => {
  it('shows tiles by default and keeps a switch to rows in the address', async () => {
    const user = userEvent.setup()
    renderAt('/ships')
    expect(list()).toHaveAttribute('data-view', 'tiles')
    await user.click(screen.getByRole('radio', { name: 'Rows' }))
    expect(location()).toContain('view=rows')
    expect(list()).toHaveAttribute('data-view', 'rows')
  })

  it('opens in rows when the address says so', () => {
    renderAt('/ships?view=rows')
    expect(screen.getByRole('radio', { name: 'Rows' })).toHaveAttribute('aria-checked', 'true')
    expect(list()).toHaveAttribute('data-view', 'rows')
  })
})

describe('filters and sort in the address', () => {
  it('filters by maker, keeping it in the address and going back to page 1', async () => {
    const user = userEvent.setup()
    renderAt('/ships?page=1')
    await user.selectOptions(screen.getAllByRole('combobox', { name: 'Maker' })[0], 'Drake Interplanetary')
    expect(location()).toContain('mfr=Drake+Interplanetary')
    expect(shipNames()).toEqual(['Drake Cutlass Black'])
  })

  it('restores filters and sort from the address', () => {
    renderAt('/ships?size=Large&sort=cargo&dir=desc')
    expect(screen.getAllByRole('combobox', { name: 'Size' })[0]).toHaveValue('Large')
    expect(screen.getAllByRole('combobox', { name: 'Sort by' })[0]).toHaveValue('cargo')
    expect(shipNames()).toEqual(['Anvil Carrack'])
  })

  it('sorts by cargo, largest first', async () => {
    const user = userEvent.setup()
    renderAt('/ships?sort=cargo')
    await user.click(screen.getAllByRole('radio', { name: 'Descending' })[0])
    expect(location()).toContain('dir=desc')
    expect(shipNames().slice(0, 2)).toEqual(['Anvil Carrack', 'Drake Cutlass Black'])
  })

  it('a back step undoes a filter change', async () => {
    const user = userEvent.setup()
    renderAt('/ships')
    await user.selectOptions(screen.getAllByRole('combobox', { name: 'Size' })[0], 'Medium')
    expect(location()).toContain('size=Medium')
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(location()).toBe('/ships')
    expect(shipNames()).toHaveLength(4)
  })

  it('names readable classes and statuses, not raw keys', () => {
    renderAt('/ships')
    const cls = screen.getAllByRole('combobox', { name: 'Class' })[0]
    expect(within(cls).getByRole('option', { name: 'Multi role' })).toHaveValue('multi_role')
    const status = screen.getAllByRole('combobox', { name: 'Status' })[0]
    expect(within(status).getByRole('option', { name: 'Flight ready' })).toHaveValue('flight_ready')
  })
})

describe('salvageable', () => {
  it('does not ask for salvage data until the filter is on', () => {
    renderAt('/ships')
    expect(salvageCalls.every((o) => o?.skip)).toBe(true)
  })

  it('filters to salvageable ships in one click, linking to their salvage tab', async () => {
    const user = userEvent.setup()
    renderAt('/ships')
    await user.click(screen.getAllByRole('switch', { name: 'Salvageable only' })[0])
    expect(location()).toContain('salvageable=1')
    expect(shipNames()).toEqual(['Anvil Carrack', 'Drake Cutlass Black'])
    expect(within(list()).getByRole('link', { name: /Anvil Carrack/ })).toHaveAttribute('href', '/ships/anvil-carrack?tab=salvage')
  })

  it('narrows salvageable ships by salvage type', () => {
    renderAt('/ships?salvageable=1&variant=derelict')
    expect(screen.getAllByRole('combobox', { name: 'Salvage type' })[0]).toHaveValue('derelict')
    expect(shipNames()).toEqual(['Drake Cutlass Black'])
  })

  it('shows the error state with a retry when salvage data fails', async () => {
    const user = userEvent.setup()
    salvageResult = { data: null, loading: false, error: 'boom', refetch: vi.fn() }
    renderAt('/ships?salvageable=1')
    const alert = screen.getByRole('alert')
    expect(alert.textContent).not.toContain('boom')
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(salvageResult.refetch).toHaveBeenCalled()
  })

  it('sends the old Salvageable page to the filter, keeping its search', () => {
    renderAt('/salvageable?q=cut&variant=derelict')
    expect(location()).toBe('/ships?q=cut&variant=derelict&salvageable=1')
    expect(shipNames()).toEqual(['Drake Cutlass Black'])
  })
})

describe('states', () => {
  it('shows a tile-shaped skeleton while loading', () => {
    shipsResult = { data: null, loading: true, error: null, refetch: vi.fn() }
    renderAt('/ships')
    expect(screen.getByRole('status')).toHaveAttribute('data-shape', 'grid')
  })

  it('shows the error state, not the raw error, and retries', async () => {
    const user = userEvent.setup()
    shipsResult = { data: null, loading: false, error: 'Internal Server Error', refetch: vi.fn() }
    renderAt('/ships')
    const alert = screen.getByRole('alert')
    expect(alert.textContent).not.toContain('Internal Server Error')
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(shipsResult.refetch).toHaveBeenCalled()
  })

  it('says when nothing matches, and clears every filter in one step', async () => {
    const user = userEvent.setup()
    renderAt('/ships?q=zzz&size=Large&sort=cargo')
    expect(screen.getByRole('heading', { name: 'No ships match' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(location()).toBe('/ships?sort=cargo')
    expect(shipNames()).toHaveLength(4)
  })
})

describe('pages of results', () => {
  const many = Array.from({ length: 31 }, (_, i) => ship(`ship-${String(i).padStart(2, '0')}`))

  it('shows 30 ships a page and moves on, keeping the page in the address', async () => {
    const user = userEvent.setup()
    shipsResult = { data: many, loading: false, error: null, refetch: vi.fn() }
    renderAt('/ships')
    expect(shipNames()).toHaveLength(30)
    const nav = screen.getByRole('navigation', { name: 'Pages' })
    expect(nav.textContent).toContain('Page 1 of 2')
    await user.click(within(nav).getByRole('button', { name: 'Next page' }))
    expect(location()).toContain('page=2')
    expect(shipNames()).toEqual(['Ship 30'])
    expect(screen.queryByRole('region', { name: /featured ship/i })).toBeNull()
  })
})

describe('Showroom frame', () => {
  it('renders the Ship Database outside the legacy navy wrapper', () => {
    render(<MemoryRouter initialEntries={['/ships']}><LegacyPage><p>New</p></LegacyPage></MemoryRouter>)
    const node = screen.getByText('New')
    expect(node.closest('.legacy-page')).toBeNull()
  })

  it('lists the page in the style guard', () => {
    const listed = JSON.parse(readFileSync(resolve(process.cwd(), 'src/ui/rebuilt-files.json'), 'utf8'))
    for (const f of ['src/pages/ShipDB.jsx', 'src/pages/shipDatabase.js', 'src/pages/Ships/SizeLineup.jsx', 'src/ui/Pagination.jsx']) {
      expect(listed).toContain(f)
    }
  })
})
