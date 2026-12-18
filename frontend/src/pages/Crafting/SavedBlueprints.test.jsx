import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import SavedBlueprints from './SavedBlueprints'

const api = vi.hoisted(() => ({
  user: null,
  userArg: [],
  session: { data: null },
  setBlueprintState: vi.fn(),
  updateUserBlueprint: vi.fn(),
  deleteUserBlueprint: vi.fn(),
  updateBlueprintBuild: vi.fn(),
  deleteBlueprintBuild: vi.fn(),
}))

vi.mock('../../hooks/useAPI', () => ({
  useUserBlueprints: (on) => { api.userArg.push(on); return api.user },
  setBlueprintState: (...a) => api.setBlueprintState(...a),
  updateUserBlueprint: (...a) => api.updateUserBlueprint(...a),
  deleteUserBlueprint: (...a) => api.deleteUserBlueprint(...a),
  updateBlueprintBuild: (...a) => api.updateBlueprintBuild(...a),
  deleteBlueprintBuild: (...a) => api.deleteBlueprintBuild(...a),
}))
vi.mock('../../lib/auth-client', () => ({ useSession: () => api.session }))

const ITEMS = [
  {
    id: 11, blueprint_uuid: 'u-rifle', crafting_blueprint_id: 1, blueprint_name: 'P4-AR Rifle', type: 'weapons', sub_type: 'rifle',
    is_owned: 1, is_wishlist: 0, crafted_quantity: 2, build_count: 1,
    builds: [{ id: 7, name: 'Full send', crafted_quantity: 1 }],
  },
  {
    id: 12, blueprint_uuid: 'u-core', crafting_blueprint_id: 3, item_name: 'ADP Core', blueprint_name: 'Adp Core 01', type: 'armour', sub_type: 'combat',
    is_owned: 0, is_wishlist: 1, crafted_quantity: 0, builds: [],
  },
  {
    id: 13, blueprint_uuid: 'u-ptu', crafting_blueprint_id: null, tag: 'BP_CRAFT_banu_tachyon', is_ptu_only: 1,
    is_owned: 1, is_wishlist: 0, builds: [],
  },
]

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}

function renderAt(url = '/crafting/saved') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/crafting/saved" element={<SavedBlueprints />} />
        <Route path="*" element={<p>Elsewhere</p>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}

const signIn = () => { api.session = { data: { user: { id: 'u1' } } } }

beforeEach(() => {
  api.session = { data: null }
  api.userArg = []
  api.user = { data: { items: ITEMS }, loading: false, error: null, refetch: vi.fn() }
  for (const f of ['setBlueprintState', 'updateUserBlueprint', 'deleteUserBlueprint', 'updateBlueprintBuild', 'deleteBlueprintBuild']) {
    api[f].mockReset().mockResolvedValue({ ok: true })
  }
})

describe('My blueprints, signed out', () => {
  it('explains what the page does and offers sign in, without asking for data', () => {
    renderAt()
    expect(screen.getByRole('tab', { name: 'My blueprints' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('heading', { name: 'Keep track of your blueprints' })).toBeInTheDocument()
    expect(screen.getByText(/Mark the blueprints you own/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
    expect(api.userArg.every((on) => on === false)).toBe(true)
  })
})

describe('My blueprints, signed in', () => {
  beforeEach(signIn)

  it('sums up what you have', () => {
    renderAt()
    expect(screen.getByText('2 owned, 1 on your wishlist, 1 saved build, 2 made.')).toBeInTheDocument()
  })

  it('lists each blueprint by name, linked to its page', () => {
    renderAt()
    const list = screen.getByRole('list', { name: 'Your blueprints' })
    expect(within(list).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['P4-AR Rifle', 'ADP Core', 'Banu Tachyon'])
    expect(within(list).getByRole('link', { name: 'P4-AR Rifle' })).toHaveAttribute('href', '/crafting/1')
    expect(screen.getByText('Weapon, rifle')).toBeInTheDocument()
    expect(screen.getByText('Only on the test server for now.')).toBeInTheDocument()
    expect(within(list).queryByRole('link', { name: 'Banu Tachyon' })).toBeNull()
  })

  it('marks owned and wishlist, then reloads', async () => {
    renderAt()
    expect(screen.getByRole('checkbox', { name: 'Owned, P4-AR Rifle' })).toBeChecked()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Owned, ADP Core' }))
    await waitFor(() => expect(api.setBlueprintState).toHaveBeenCalledWith({ blueprintUuid: 'u-core', owned: true }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove ADP Core from your wishlist' }))
    await waitFor(() => expect(api.setBlueprintState).toHaveBeenCalledWith({ blueprintUuid: 'u-core', wishlist: false }))
    expect(api.user.refetch).toHaveBeenCalled()
  })

  it('counts how many you have made', async () => {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'One more, Made, P4-AR Rifle' }))
    await waitFor(() => expect(api.updateUserBlueprint).toHaveBeenCalledWith(11, { craftedQuantity: 3 }))
  })

  it('opens the quality sim for a blueprint', () => {
    renderAt()
    expect(screen.getByRole('link', { name: 'Quality sim, P4-AR Rifle' })).toHaveAttribute('href', '/crafting/1?tab=quality')
  })

  it('removes a blueprint after asking', async () => {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Remove P4-AR Rifle' }))
    const dialog = screen.getByRole('dialog', { name: 'Remove P4-AR Rifle from your blueprints?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(api.deleteUserBlueprint).toHaveBeenCalledWith(11))
  })

  it('lists saved builds under their blueprint, each linked to its quality sim', async () => {
    renderAt()
    const builds = screen.getByRole('list', { name: 'Builds for P4-AR Rifle' })
    expect(within(builds).getByRole('link', { name: 'Full send' })).toHaveAttribute('href', '/crafting/1?tab=quality&build=7')
    fireEvent.click(within(builds).getByRole('button', { name: 'One more, Made, Full send' }))
    await waitFor(() => expect(api.updateBlueprintBuild).toHaveBeenCalledWith(7, { craftedQuantity: 2 }))
  })

  it('renames a build', async () => {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Rename Full send' }))
    const dialog = screen.getByRole('dialog', { name: 'Rename Full send' })
    const field = within(dialog).getByRole('textbox', { name: 'Build name' })
    expect(field).toHaveValue('Full send')
    fireEvent.change(field, { target: { value: 'Max DPS' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save name' }))
    await waitFor(() => expect(api.updateBlueprintBuild).toHaveBeenCalledWith(7, { name: 'Max DPS' }))
  })

  it('deletes a build after asking', async () => {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Delete Full send' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete Full send?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete build' }))
    await waitFor(() => expect(api.deleteBlueprintBuild).toHaveBeenCalledWith(7))
  })

  it('says when a change fails', async () => {
    api.setBlueprintState.mockRejectedValue(new Error('500'))
    renderAt()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Owned, ADP Core' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Your blueprints didn't update. Try again.")
  })

  it('filters by what you choose to show, kept in the address', () => {
    renderAt()
    fireEvent.click(screen.getByRole('radio', { name: /Wishlist/ }))
    expect(screen.getByTestId('where')).toHaveTextContent('/crafting/saved?show=wishlist')
    const list = screen.getByRole('list', { name: 'Your blueprints' })
    expect(within(list).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['ADP Core'])
  })

  it('says when a filter shows nothing', () => {
    api.user = { data: { items: [ITEMS[1]] }, loading: false, error: null, refetch: vi.fn() }
    renderAt('/crafting/saved?show=owned')
    expect(screen.getByRole('heading', { name: 'Nothing here yet' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show all' }))
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/crafting\/saved$/)
  })

  it('points a new player to the blueprint list', () => {
    api.user = { data: { items: [] }, loading: false, error: null, refetch: vi.fn() }
    renderAt()
    expect(screen.getByRole('heading', { name: 'No blueprints yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse blueprints' })).toHaveAttribute('href', '/crafting')
  })

  it('shows loading and error states', () => {
    api.user = { data: null, loading: true, error: null, refetch: vi.fn() }
    const { unmount } = renderAt()
    expect(screen.getByRole('status')).toHaveTextContent('Loading your blueprints')
    unmount()
    const refetch = vi.fn()
    api.user = { data: null, loading: false, error: 'boom', refetch }
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalled()
  })
})
