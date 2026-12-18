import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import QualitySimPage from './QualitySimPage'

const api = vi.hoisted(() => ({ crafting: null }))

vi.mock('../../hooks/useAPI', () => ({ useCrafting: () => api.crafting }))
vi.mock('./QualitySim', () => ({
  default: ({ blueprint }) => <p>Quality sim for {blueprint.name}</p>,
}))

const mod = { key: 'weapon_damage', name: 'Damage', start_quality: 0, end_quality: 1000, modifier_at_start: 1, modifier_at_end: 1.2 }
const BLUEPRINTS = [
  { id: 1, name: 'P4-AR Rifle', type: 'weapons', sub_type: 'rifle', tag: 'BP_CRAFT_behr_rifle', slots: [{ resource_name: 'Iron', modifiers: [mod] }] },
  { id: 2, name: 'Coda SMG', type: 'weapons', sub_type: 'smg', tag: 'BP_CRAFT_kast_smg', slots: [{ resource_name: 'Iron', modifiers: [mod] }] },
  { id: 3, name: 'ADP Core', type: 'armour', sub_type: 'combat', slots: [{ resource_name: 'Tin', modifiers: [mod] }] },
  { id: 4, name: 'Fixed Pistol', type: 'weapons', sub_type: 'pistol', tag: 'BP_CRAFT_x_pistol', slots: [{ resource_name: 'Iron', modifiers: [] }] },
]

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}

function renderAt(url) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/crafting/sim" element={<QualitySimPage />} />
        <Route path="*" element={<p>Elsewhere</p>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  api.crafting = { data: { blueprints: BLUEPRINTS }, loading: false, error: null, refetch: vi.fn() }
})

describe('Quality sim page', () => {
  it('sits in the Crafting tab row with Quality sim selected', () => {
    renderAt('/crafting/sim')
    expect(screen.getByRole('heading', { level: 1, name: 'Crafting' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Quality sim' })).toHaveAttribute('aria-selected', 'true')
  })

  it('lists the blueprints you can simulate, by category, each linking to its simulator', () => {
    renderAt('/crafting/sim')
    const strip = screen.getByRole('group', { name: 'Category' })
    expect(within(strip).getAllByRole('button').map((b) => b.textContent)).toEqual(['FPS weapons2', 'Armour1'])
    const list = screen.getByRole('list', { name: 'Blueprints to simulate' })
    const links = within(list).getAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual([expect.stringContaining('Coda SMG'), expect.stringContaining('P4-AR Rifle')])
    expect(links[1]).toHaveAttribute('href', '/crafting/sim?type=fps_weapon&bp=1')
    expect(screen.queryByText('Fixed Pistol')).toBeNull()
  })

  it('keeps the category and search in the address', () => {
    renderAt('/crafting/sim')
    fireEvent.click(within(screen.getByRole('group', { name: 'Category' })).getByRole('button', { name: /Armour/ }))
    expect(screen.getByTestId('where')).toHaveTextContent('/crafting/sim?type=fps_armour')
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search blueprints' }), { target: { value: 'adp' } })
    expect(screen.getByTestId('where')).toHaveTextContent('/crafting/sim?type=fps_armour&q=adp')
  })

  it('opens an old link that names a category by its old name', () => {
    renderAt('/crafting/sim?type=armour')
    expect(within(screen.getByRole('group', { name: 'Category' })).getByRole('button', { name: /Armour/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('link', { name: /ADP Core/ })).toBeInTheDocument()
  })

  it('says when nothing matches, and shows everything again', () => {
    renderAt('/crafting/sim?q=zzz')
    expect(screen.getByRole('heading', { name: 'No blueprints match' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show all blueprints' }))
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/crafting\/sim$/)
  })

  it('shows the simulator for the chosen blueprint, with a way back and to its details', () => {
    renderAt('/crafting/sim?type=fps_weapon&bp=1')
    expect(screen.getByRole('heading', { level: 2, name: 'P4-AR Rifle' })).toBeInTheDocument()
    expect(screen.getByText('Rifle, 1 material')).toBeInTheDocument()
    expect(screen.getByText('Quality sim for P4-AR Rifle')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All FPS weapons' })).toHaveAttribute('href', '/crafting/sim?type=fps_weapon')
    expect(screen.getByRole('link', { name: 'Blueprint details' })).toHaveAttribute('href', '/crafting/1')
  })

  it('says when the chosen blueprint is not there', () => {
    renderAt('/crafting/sim?bp=999')
    expect(screen.getByRole('heading', { name: 'Blueprint not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Choose another blueprint' })).toHaveAttribute('href', '/crafting/sim')
  })

  it('shows loading and error states', () => {
    api.crafting = { data: null, loading: true, error: null, refetch: vi.fn() }
    const { unmount } = renderAt('/crafting/sim')
    expect(screen.getByRole('status')).toHaveTextContent('Loading blueprints')
    unmount()
    const refetch = vi.fn()
    api.crafting = { data: null, loading: false, error: 'boom', refetch }
    renderAt('/crafting/sim')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalled()
  })
})
