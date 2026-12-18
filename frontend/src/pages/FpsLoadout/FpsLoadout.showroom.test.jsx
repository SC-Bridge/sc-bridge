// The FPS loadout page on the Showroom kit (UX overhaul plan 26): frame,
// states, loadout bar, sections and save messages. Container behaviour (picks,
// drops, bench routing) stays covered by LoadoutContainer.test.jsx.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'

const RIFLE = {
  uuid: 'w-primary', name: 'P4-AR Rifle', type: 'weapons', sub_type: 'rifle',
  base_stats: { damage: 22, rounds_per_minute: 600, dps: 220, ammo_capacity: 30 },
  slots: [{ name: 'Frame', resource_name: 'Titanium', slot_type: 'resource', modifiers: [] }],
}
const CORE = {
  uuid: 'a-core', name: 'Marauder_Core_01', type: 'armour', sub_type: 'core',
  base_stats: { item_name: 'Marauder Core', armour_slot: 'core', armour_weight: 'heavy', resist_physical: 0.4, weight: 6 },
  slots: [{ name: 'Padding', resource_name: 'Synthetic Fiber', slot_type: 'resource', modifiers: [] }],
}
const GROUND_OPS = {
  id: 1, name: 'Ground Ops', slots: [
    { slot_key: 'primary', item_uuid: 'w-primary', item_name: 'P4-AR Rifle', owned: true, wishlisted: false, config: { qualities: { 0: 500 }, attachments: {} } },
    { slot_key: 'core', item_uuid: 'a-core', item_name: 'Marauder Core', owned: false, wishlisted: true, config: { qualities: {} } },
  ],
}
const NIGHT_RAID = { id: 2, name: 'Night Raid', slots: [] }

const api = vi.hoisted(() => ({
  loadouts: null,
  crafting: null,
  putLoadoutSlot: vi.fn(),
  createFpsLoadout: vi.fn(),
  duplicateFpsLoadout: vi.fn(),
}))

vi.mock('../../hooks/useAPI', () => ({
  useFpsLoadouts: () => api.loadouts,
  useCrafting: () => api.crafting,
  createFpsLoadout: (...a) => api.createFpsLoadout(...a),
  putLoadoutSlot: (...a) => api.putLoadoutSlot(...a),
  duplicateFpsLoadout: (...a) => api.duplicateFpsLoadout(...a),
  useWeaponBench: () => ({ data: { attachments: [], magazines: [] }, loading: false, error: null }),
  useItemBuilds: () => ({ data: { items: [] }, loading: false, error: null, refetch: vi.fn() }),
  useUserBlueprints: () => ({ data: { items: [] }, loading: false, error: null }),
  useUtilityItems: () => ({ data: { items: [] }, loading: false, error: null }),
  createItemBuild: vi.fn(() => Promise.resolve({})),
  deleteItemBuild: vi.fn(() => Promise.resolve({})),
  useLootCollection: () => ({ data: [], loading: false }),
  useLootWishlist: () => ({ data: [], loading: false }),
}))
vi.mock('../../lib/auth-client', () => ({ useSession: () => ({ data: { user: { id: 'u1' } } }) }))

import FpsLoadout from './index'

beforeEach(() => {
  api.loadouts = { data: { items: [GROUND_OPS, NIGHT_RAID] }, loading: false, error: null, refetch: vi.fn() }
  api.crafting = { data: { blueprints: [RIFLE, CORE] }, loading: false, error: null, refetch: vi.fn() }
  api.putLoadoutSlot.mockReset().mockResolvedValue({ ok: true })
  api.createFpsLoadout.mockReset().mockResolvedValue({ id: 3 })
  api.duplicateFpsLoadout.mockReset().mockResolvedValue({ ok: true, id: 4 })
})

describe('FPS loadout page', () => {
  it('has a page heading and a plain note that the page is still being built', () => {
    render(<FpsLoadout />)
    expect(screen.getByRole('heading', { level: 1, name: 'FPS loadout' })).toBeInTheDocument()
    expect(screen.getByText(/still being built/i)).toBeInTheDocument()
  })

  it('lays the page out in named sections', () => {
    render(<FpsLoadout />)
    for (const name of ['Your kit', 'Craft bench', 'Item source', 'Totals']) {
      expect(screen.getByRole('region', { name: new RegExp(`^${name}`) })).toBeInTheDocument()
    }
    const kit = screen.getByRole('region', { name: /^Your kit/ })
    expect(within(kit).getByRole('heading', { level: 3, name: 'Weapons' })).toBeInTheDocument()
    expect(within(kit).getByRole('heading', { level: 3, name: 'Armour' })).toBeInTheDocument()
  })

  it('chooses the loadout from a list, and makes new and duplicate loadouts', async () => {
    render(<FpsLoadout />)
    const pick = screen.getByRole('combobox', { name: 'Loadout' })
    expect(pick).toHaveValue('1')
    expect(within(pick).getAllByRole('option').map((o) => o.textContent)).toEqual(['Ground Ops', 'Night Raid'])
    fireEvent.change(pick, { target: { value: '2' } })
    expect(screen.getByRole('region', { name: /^Your kit/ })).toHaveTextContent('Night Raid')

    fireEvent.click(screen.getByRole('button', { name: 'New loadout' }))
    await waitFor(() => expect(api.createFpsLoadout).toHaveBeenCalledWith({ name: 'Loadout 3' }))
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }))
    await waitFor(() => expect(api.duplicateFpsLoadout).toHaveBeenCalled())
  })

  it('names each slot with what is in it, and whether you own it', () => {
    render(<FpsLoadout />)
    expect(screen.getByRole('button', { name: /^Primary: P4-AR Rifle, owned/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /^Core: Marauder Core, on your wishlist/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Helmet: empty/ })).toBeInTheDocument()
  })

  it('sets the bench item into the selected slot, and says so', async () => {
    render(<FpsLoadout />)
    fireEvent.click(screen.getByRole('button', { name: 'Set to loadout, Primary' }))
    await waitFor(() => expect(api.putLoadoutSlot).toHaveBeenCalled())
    expect(await screen.findByText('Saved P4-AR Rifle to Primary.')).toHaveAttribute('role', 'status')
  })

  it('says when a save fails', async () => {
    api.putLoadoutSlot.mockRejectedValue(new Error('500'))
    render(<FpsLoadout />)
    fireEvent.click(screen.getByRole('button', { name: 'Set to loadout, Primary' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("The loadout didn't save. Try again.")
  })

  it('shows a loading state while the loadouts or blueprints load', () => {
    api.loadouts = { data: null, loading: true, error: null, refetch: vi.fn() }
    render(<FpsLoadout />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading your loadouts')
    expect(screen.queryByRole('region', { name: /^Your kit/ })).toBeNull()
  })

  it('shows an error with a retry when a request fails', () => {
    const refetch = vi.fn()
    api.crafting = { data: null, loading: false, error: 'boom', refetch }
    render(<FpsLoadout />)
    expect(screen.getByRole('alert')).toHaveTextContent("The loadout page didn't load")
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalled()
  })

  it('starts a player with no loadouts on an empty kit that their first save creates', () => {
    api.loadouts = { data: { items: [] }, loading: false, error: null, refetch: vi.fn() }
    render(<FpsLoadout />)
    expect(screen.getByText('You have no saved loadout yet. Setting an item into a slot creates one.')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Loadout' })).toBeNull()
  })
})
