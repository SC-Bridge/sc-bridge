import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import PaintBrowser from './PaintBrowser'
import PaintDetail from './PaintDetail'

// Paints list and paint detail as Showroom pages (UX overhaul plan 19).

const R = (hash) => ({ hash, width: 2048, height: 1024, view: 'iso' })

const paint = (id, name, vehicles, over = {}) => ({
  id,
  name,
  slug: name.toLowerCase().replace(/\s+/g, '-'),
  class_name: `paint_${id}`,
  image_url: null,
  vehicles,
  render: R(`h${id}`),
  render_item_key: 'aegs_gladius',
  ...over,
})

const GLADIUS = { id: 5, name: 'Gladius', slug: 'aegis-gladius' }
const CUTLASS = { id: 6, name: 'Cutlass Black', slug: 'drake-cutlass-black' }

const PAINTS = [
  paint(1, 'Valiant', [GLADIUS]),
  paint(2, 'Ghoulish Green', [CUTLASS, GLADIUS]),
  paint(3, 'Store Art Only', [CUTLASS], { render: null, render_item_key: null, image_url_medium: 'https://rsi.example/store.jpg' }),
]

const DETAIL = {
  id: 1, name: 'Valiant', slug: 'valiant', class_name: 'Paint_Gladius_Valiant', uuid: 'abc-123',
  description: 'A paint for the brave.',
  manufacturer_name: 'Aegis Dynamics',
  image_url: 'https://rsi.example/valiant.jpg',
  render: R('g1'),
  vehicles: [
    { id: 5, name: 'Gladius', slug: 'aegis-gladius', image_url: null, manufacturer_name: 'Aegis Dynamics' },
    { id: 7, name: 'Gladius Valiant', slug: 'aegis-gladius-valiant', image_url: 'https://rsi.example/gv.jpg', manufacturer_name: 'Aegis Dynamics' },
    { id: 8, name: 'Gladius Pirate', slug: 'aegis-gladius-pirate', image_url: '/media/relative.jpg', manufacturer_name: 'Aegis Dynamics' },
  ],
  hull_renders: [
    { vehicle_slug: 'aegis-gladius', vehicle_name: 'Gladius', item_key: 'aegs_gladius', render: R('g1') },
    { vehicle_slug: 'aegis-gladius-valiant', vehicle_name: 'Gladius Valiant', item_key: 'aegs_gladius_valiant', render: R('g2') },
  ],
}

const { state } = vi.hoisted(() => ({ state: { list: null, detail: null, calls: [] } }))

vi.mock('../hooks/useAPI', () => ({
  usePaints: () => state.list,
  usePaintDetail: () => state.detail,
}))

vi.mock('../hooks/useRenderVariants', () => ({
  useRenderVariants: (kind, itemKey) => {
    state.calls.push([kind, itemKey])
    return { variants: [{ variant: '', view: 'iso', hash: 'v0', width: 2048, height: 1024, name: null }], loading: false, error: null }
  },
}))

const ok = (data) => ({ data, loading: false, error: null, errorStatus: null, refetch: vi.fn() })

beforeEach(() => {
  state.list = ok(PAINTS)
  state.detail = ok(DETAIL)
  state.calls = []
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

function Location() {
  const loc = useLocation()
  return <p data-testid="location">{loc.pathname + loc.search}</p>
}

function at(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/paints" element={<><PaintBrowser /><Location /></>} />
        <Route path="/paints/:slug" element={<PaintDetail />} />
      </Routes>
    </MemoryRouter>,
  )
}

const list = () => screen.getByRole('list', { name: 'Paints' })
const names = () => within(list()).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)

describe('Paints list', () => {
  it('shows every paint as a tile linking to its page', () => {
    at('/paints')
    expect(screen.getByRole('heading', { level: 1, name: 'Paints' })).toBeInTheDocument()
    expect(screen.getByText('3 paints')).toBeInTheDocument()
    expect(list()).toHaveAttribute('data-view', 'tiles')
    expect(within(list()).getByRole('link', { name: /Valiant/ })).toHaveAttribute('href', '/paints/valiant')
  })

  it('names the one ship a paint fits, or how many it fits', () => {
    at('/paints')
    expect(within(list()).getByRole('link', { name: /Valiant/ })).toHaveTextContent('Gladius')
    expect(within(list()).getByRole('link', { name: /Ghoulish Green/ })).toHaveTextContent('2 ships')
  })

  it('shows the render, or the store image when a paint has no render', () => {
    at('/paints')
    expect(screen.getByAltText('Valiant')).toHaveAttribute('src', 'https://renders.scbridge.app/h1/512.webp')
    expect(screen.getByAltText('Store Art Only')).toHaveAttribute('src', 'https://rsi.example/store.jpg')
  })

  it('filters by ship and keeps the choice in the address', async () => {
    at('/paints')
    await userEvent.selectOptions(screen.getByLabelText('Ship'), 'aegis-gladius')
    expect(names()).toEqual(['Valiant', 'Ghoulish Green'])
    expect(screen.getByTestId('location').textContent).toContain('ship=aegis-gladius')
  })

  it('reads an existing ?ship= address', () => {
    at('/paints?ship=drake-cutlass-black')
    expect(names()).toEqual(['Ghoulish Green', 'Store Art Only'])
    expect(screen.getByLabelText('Ship')).toHaveValue('drake-cutlass-black')
  })

  it('searches paint names and ship names', async () => {
    at('/paints')
    await userEvent.type(screen.getByLabelText('Search paints'), 'cutlass')
    expect(names()).toEqual(['Ghoulish Green', 'Store Art Only'])
  })

  it('shows rows for ?view=list and switches back to tiles', async () => {
    at('/paints?view=list')
    expect(list()).toHaveAttribute('data-view', 'rows')
    await userEvent.click(screen.getByRole('radio', { name: 'Tiles' }))
    expect(list()).toHaveAttribute('data-view', 'tiles')
    expect(screen.getByTestId('location').textContent).not.toContain('view=list')
  })

  it('opens the large view from a tile with a render', async () => {
    at('/paints')
    expect(screen.queryByRole('button', { name: 'Open large view of Store Art Only' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Open large view of Valiant' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(state.calls).toContainEqual(['vehicle', 'aegs_gladius'])
  })

  it('offers to clear the filters when nothing matches', async () => {
    at('/paints?q=nothing-like-this')
    expect(screen.getByText('No paints match')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(names()).toHaveLength(3)
  })

  it('pages a long list', async () => {
    state.list = ok(Array.from({ length: 40 }, (_, i) => paint(i + 1, `Paint ${String(i + 1).padStart(2, '0')}`, [GLADIUS])))
    at('/paints')
    expect(names()).toHaveLength(36)
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(names()).toHaveLength(4)
    expect(screen.getByTestId('location').textContent).toContain('page=2')
  })

  it('shows loading and a retry on error', async () => {
    state.list = { data: null, loading: true, error: null, refetch: vi.fn() }
    const { unmount } = at('/paints')
    expect(screen.getByText('Loading paints')).toBeInTheDocument()
    unmount()
    const refetch = vi.fn()
    state.list = { data: null, loading: false, error: 'boom', refetch }
    at('/paints')
    expect(screen.queryByText('boom')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(refetch).toHaveBeenCalled()
  })
})

describe('Paint detail', () => {
  it('shows the paint on the shared detail layout', () => {
    at('/paints/valiant')
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Paints' })).toHaveAttribute('href', '/paints')
    expect(screen.getByRole('heading', { level: 1, name: 'Valiant' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Paint summary' })).getByText('Aegis Dynamics')).toBeInTheDocument()
    expect(screen.getByText('A paint for the brave.')).toBeInTheDocument()
    expect(screen.getByAltText('Valiant')).toHaveAttribute('src', 'https://renders.scbridge.app/g1/2048.webp')
  })

  it('links to every ship the paint fits', () => {
    at('/paints/valiant')
    const ships = screen.getByRole('list', { name: 'Ships this paint fits' })
    const links = within(ships).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/ships/aegis-gladius', '/ships/aegis-gladius-valiant', '/ships/aegis-gladius-pirate',
    ])
    expect(screen.getByRole('heading', { name: 'Fits 3 ships' })).toBeInTheDocument()
  })

  it('pictures each ship with the paint render, else an absolute ship image', () => {
    at('/paints/valiant')
    const ships = screen.getByRole('list', { name: 'Ships this paint fits' })
    const srcs = within(ships).getAllByRole('img').map((img) => img.getAttribute('src'))
    expect(srcs).toEqual(['https://renders.scbridge.app/g1/512.webp', 'https://renders.scbridge.app/g2/512.webp'])
    expect(within(ships).getByRole('heading', { name: 'Gladius Pirate' })).toBeInTheDocument()
  })

  it('opens the large view of the paint on its first hull', async () => {
    at('/paints/valiant')
    expect(screen.queryByRole('dialog')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Open large view' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(state.calls).toContainEqual(['vehicle', 'aegs_gladius'])
  })

  it('opens the large view of the paint on any hull with a render', async () => {
    at('/paints/valiant')
    expect(screen.queryByRole('button', { name: 'View Valiant on Gladius Pirate' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'View Valiant on Gladius Valiant' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(state.calls).toContainEqual(['vehicle', 'aegs_gladius_valiant'])
  })

  it('says so when no ship is linked', () => {
    state.detail = ok({ ...DETAIL, vehicles: [], hull_renders: [], render: null })
    at('/paints/valiant')
    expect(screen.getByText('No ships are linked to this paint.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open large view' })).toBeNull()
    expect(screen.getByAltText('Valiant')).toHaveAttribute('src', 'https://rsi.example/valiant.jpg')
  })

  it('shows not found for an unknown paint', () => {
    state.detail = { data: null, loading: false, error: 'Not found', errorStatus: 404, refetch: vi.fn() }
    at('/paints/nope')
    expect(screen.getByRole('heading', { name: 'Paint not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All paints' })).toHaveAttribute('href', '/paints')
  })

  it('shows loading and a retry on error', async () => {
    state.detail = { data: null, loading: true, error: null, refetch: vi.fn() }
    const { unmount } = at('/paints/valiant')
    expect(screen.getByText('Loading paint')).toBeInTheDocument()
    unmount()
    const refetch = vi.fn()
    state.detail = { data: null, loading: false, error: 'boom', errorStatus: 500, refetch }
    at('/paints/valiant')
    expect(screen.queryByText('boom')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(refetch).toHaveBeenCalled()
  })

  it('never prints undefined or NaN', () => {
    state.detail = ok({ ...DETAIL, description: null, manufacturer_name: null, uuid: null })
    const { container } = at('/paints/valiant')
    expect(container.textContent).not.toMatch(/undefined|NaN|null/)
  })
})

describe('Paints files', () => {
  it('lists the rebuilt files in the style guard', () => {
    const listed = JSON.parse(readFileSync(resolve(process.cwd(), 'src/ui/rebuilt-files.json'), 'utf8'))
    for (const f of ['src/pages/PaintBrowser.jsx', 'src/pages/PaintDetail.jsx', 'src/pages/Paints/paintImages.js']) {
      expect(listed).toContain(f)
    }
  })
})
