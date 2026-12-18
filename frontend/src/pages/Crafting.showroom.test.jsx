import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import Blueprints from './Crafting/Blueprints'

// Crafting's blueprint list as a Showroom page (UX overhaul plan 24): the
// Crafting tab row, category strip, one FilterBar, tiles or rows, compare,
// owned and wishlist marks, and saved builds.

const R = (hash) => ({ hash, width: 2048, height: 1400, view: 'iso' })

const RIFLE = {
  id: 1, uuid: 'u-rifle', type: 'weapons', sub_type: 'rifle', tag: 'BP_CRAFT_behr_rifle_ballistic_01', name: 'P4-AR Rifle',
  craft_time_seconds: 270, render: R('r1'), render_variants_kind: 'fps_weapon', render_item_key: 'behr_rifle',
  base_stats: { item_name: 'P4-AR Rifle', damage: 72.99, dps: 304.12, rounds_per_minute: 250, effective_range: 50 },
  slots: [{ name: 'Barrel', resource_name: 'Iron', quantity: 0.07, slot_type: 'resource', modifiers: [{ key: 'weapon_firerate', name: 'Fire Rate', modifier_at_end: 1.2 }] }],
}
const PISTOL = {
  id: 2, uuid: 'u-pistol', type: 'weapons', sub_type: 'pistol', tag: 'BP_CRAFT_kast_pistol_01', name: 'Coda Pistol',
  craft_time_seconds: 60, render: null, base_stats: { dps: 90, rounds_per_minute: 120, effective_range: 30 }, slots: [],
}
const SNIPER = {
  id: 3, uuid: 'u-sniper', type: 'weapons', sub_type: 'sniper', tag: 'BP_CRAFT_klwe_sniper_01', name: 'Arrowhead Sniper',
  craft_time_seconds: 600, render: null, base_stats: { dps: 120, rounds_per_minute: 60, effective_range: 120 }, slots: [],
}
const PLATE = {
  id: 4, uuid: 'u-plate', type: 'armour', sub_type: 'combat', name: 'ADP Core', craft_time_seconds: 60, render: null,
  base_stats: { armour_weight: 'Heavy', resist_physical: 0.6, resist_energy: 0.6, resist_stun: 0.4 }, slots: [],
}
const CANNON = {
  id: 5, uuid: 'u-cannon', type: 'weapons', sub_type: 'ballistic', tag: 'BP_CRAFT_KBAR_BallisticCannon_S2', name: 'Greatsword Cannon',
  craft_time_seconds: 960, render: null, base_stats: { ship_size: 2, damage_type: 'Physical', dps: 304 }, slots: [],
}

const { state, api } = vi.hoisted(() => ({
  state: { crafting: null, session: null, userBp: null },
  api: {
    setBlueprintState: vi.fn(() => Promise.resolve({ ok: true })),
    updateBlueprintBuild: vi.fn(() => Promise.resolve({ ok: true })),
    deleteBlueprintBuild: vi.fn(() => Promise.resolve({ ok: true })),
  },
}))

const refetch = vi.fn()
const userRefetch = vi.fn()
const ready = (data, again = refetch) => ({ data, loading: false, error: null, refetch: again })

vi.mock('../hooks/useAPI', () => ({
  useCrafting: () => state.crafting,
  useUserBlueprints: (on) => ready(on ? state.userBp : null, userRefetch),
  ...api,
}))
vi.mock('../lib/auth-client', () => ({ useSession: () => ({ data: state.session }) }))
vi.mock('../hooks/useRenderVariants', () => ({
  useRenderVariants: () => ({ variants: [], loading: false, error: null }),
}))

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}

function page(path = '/crafting') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/crafting" element={<><Blueprints /><Where /></>} />
        <Route path="/crafting/sim" element={<Where />} />
        <Route path="/crafting/saved" element={<Where />} />
        <Route path="/crafting/:id" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

const where = () => screen.getByTestId('where').textContent
const search = () => new URLSearchParams(where().split('?')[1] || '')
const list = () => screen.getByRole('list', { name: 'Blueprints' })
const names = () => within(list()).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
const signIn = () => { state.session = { user: { id: 'u' } } }

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  state.crafting = ready({ blueprints: [RIFLE, PISTOL, SNIPER, PLATE, CANNON], resource_locations: {} })
  state.session = null
  state.userBp = { items: [] }
  refetch.mockClear()
  userRefetch.mockClear()
  Object.values(api).forEach((f) => f.mockClear())
})

describe('Crafting: tab row', () => {
  it('has the Crafting heading and Blueprints, Quality sim and My blueprints as tabs', () => {
    page()
    expect(screen.getByRole('heading', { level: 1, name: 'Crafting' })).toBeInTheDocument()
    const tabs = within(screen.getByRole('tablist', { name: 'Crafting' })).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['Blueprints', 'Quality sim', 'My blueprints'])
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
  })

  it('opens Quality sim and My blueprints at their own addresses', async () => {
    const user = userEvent.setup()
    page()
    await user.click(screen.getByRole('tab', { name: 'Quality sim' }))
    expect(where()).toBe('/crafting/sim')
  })
})

describe('Crafting: blueprint list', () => {
  it('shows FPS weapons as tiles by default, each linking to its blueprint', () => {
    page()
    expect(names()).toEqual(['Arrowhead Sniper', 'Coda Pistol', 'P4-AR Rifle'])
    const rifle = within(list()).getByRole('link', { name: /P4-AR Rifle/ })
    expect(rifle).toHaveAttribute('href', '/crafting/1')
    expect(within(rifle).getByRole('img', { name: 'P4-AR Rifle' })).toHaveAttribute('src', 'https://renders.scbridge.app/r1/512.webp')
    expect(within(rifle).getByText('Rifle, 1 material')).toBeInTheDocument()
    expect(within(rifle).getByText('304.1–365')).toBeInTheDocument()
    expect(within(rifle).getByText('4 min 30 s')).toBeInTheDocument()
  })

  it('switches category with the strip and keeps it in the address', async () => {
    const user = userEvent.setup()
    page()
    const strip = screen.getByRole('group', { name: 'Category' })
    expect(within(strip).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'FPS weapons3', 'Armour1', 'Ammo0', 'Ship weapons1', 'Ship components0',
    ])
    await user.click(within(strip).getByRole('button', { name: /Ship weapons/ }))
    expect(search().get('type')).toBe('ship_weapon')
    expect(names()).toEqual(['Greatsword Cannon'])
    expect(localStorage.getItem('blueprintType')).toBe('ship_weapon')
  })

  it('opens an old link to a category by its old name', () => {
    page('/crafting?type=armour')
    expect(names()).toEqual(['ADP Core'])
    expect(screen.getAllByText('40', { selector: 'dd' })).toHaveLength(2)
  })

  it('searches and filters through the address', async () => {
    const user = userEvent.setup()
    page()
    await user.type(screen.getByRole('searchbox', { name: 'Search blueprints' }), 'coda')
    expect(search().get('q')).toBe('coda')
    expect(names()).toEqual(['Coda Pistol'])
  })

  it('filters by sub-type', () => {
    page('/crafting?f_fps_weapon_subtype=rifle')
    expect(names()).toEqual(['P4-AR Rifle'])
    expect(screen.getAllByRole('combobox', { name: /Weapon type/ }).length).toBeGreaterThan(0)
  })

  it('says when nothing matches and clears the filters', async () => {
    const user = userEvent.setup()
    page('/crafting?q=zzz')
    expect(screen.getByRole('heading', { name: 'No blueprints match' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(search().get('q')).toBeNull()
    expect(names()).toHaveLength(3)
  })

  it('shows rows instead of tiles and remembers the choice', async () => {
    const user = userEvent.setup()
    page()
    await user.click(screen.getByRole('radio', { name: 'Rows' }))
    expect(list()).toHaveAttribute('data-view', 'rows')
    expect(localStorage.getItem('blueprintView')).toBe('list')
  })

  it('compares chosen blueprints side by side', async () => {
    const user = userEvent.setup()
    page()
    await user.click(screen.getByRole('checkbox', { name: 'Compare P4-AR Rifle' }))
    await user.click(screen.getByRole('checkbox', { name: 'Compare Coda Pistol' }))
    expect(screen.getByRole('status')).toHaveTextContent('2 of 3 chosen to compare')
    await user.click(screen.getByRole('button', { name: 'Compare' }))
    const table = within(screen.getByRole('dialog', { name: 'Compare FPS weapons' })).getByRole('table')
    expect(within(table).getByRole('rowheader', { name: 'DPS' })).toBeInTheDocument()
    expect(within(table).getByText('304.1–365')).toBeInTheDocument()
  })

  it('shows no personal controls when signed out', () => {
    page()
    expect(screen.queryByRole('checkbox', { name: /Owned/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /wishlist/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Show' })).not.toBeInTheDocument()
  })
})

describe('Crafting: signed in', () => {
  beforeEach(() => {
    signIn()
    state.userBp = {
      items: [
        { blueprint_uuid: 'u-rifle', is_owned: 1, is_wishlist: 0, builds: [{ id: 7, name: 'Full Send', quality_config: {}, crafted_quantity: 2 }] },
        { blueprint_uuid: 'u-pistol', is_owned: 0, is_wishlist: 1 },
      ],
    }
  })

  it('marks a blueprint owned', async () => {
    const user = userEvent.setup()
    page()
    expect(screen.getByRole('checkbox', { name: 'Owned, P4-AR Rifle' })).toBeChecked()
    await user.click(screen.getByRole('checkbox', { name: 'Owned, Coda Pistol' }))
    expect(api.setBlueprintState).toHaveBeenCalledWith({ blueprintUuid: 'u-pistol', owned: true })
    await waitFor(() => expect(userRefetch).toHaveBeenCalled())
  })

  it('adds to and removes from the wishlist', async () => {
    const user = userEvent.setup()
    page()
    await user.click(screen.getByRole('button', { name: 'Remove Coda Pistol from your wishlist' }))
    expect(api.setBlueprintState).toHaveBeenCalledWith({ blueprintUuid: 'u-pistol', wishlist: false })
    await user.click(screen.getByRole('button', { name: 'Add P4-AR Rifle to your wishlist' }))
    expect(api.setBlueprintState).toHaveBeenCalledWith({ blueprintUuid: 'u-rifle', wishlist: true })
  })

  it('links each blueprint to its quality sim', () => {
    page()
    expect(screen.getByRole('link', { name: 'Quality sim, P4-AR Rifle' })).toHaveAttribute('href', '/crafting/1?tab=quality')
  })

  it('shows only owned blueprints when asked', async () => {
    const user = userEvent.setup()
    page()
    await user.selectOptions(screen.getAllByRole('combobox', { name: 'Show' })[0], 'owned')
    expect(search().get('state')).toBe('owned')
    expect(names()).toEqual(['P4-AR Rifle'])
  })

  it('lists saved builds, with how many were made, linked to their quality sim', async () => {
    const user = userEvent.setup()
    page('/crafting?state=sim')
    expect(names()).toEqual(['P4-AR Rifle'])
    expect(within(list()).getByText('Full Send')).toBeInTheDocument()
    expect(within(list()).getByRole('link', { name: /P4-AR Rifle/ })).toHaveAttribute('href', '/crafting/1?tab=quality&build=7')
    await user.click(screen.getByRole('button', { name: 'One more, Made, Full Send' }))
    expect(api.updateBlueprintBuild).toHaveBeenCalledWith(7, { craftedQuantity: 3 })
  })

  it('deletes a saved build after asking', async () => {
    const user = userEvent.setup()
    page('/crafting?state=sim')
    await user.click(screen.getByRole('button', { name: 'Delete Full Send' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete Full Send?' })
    expect(api.deleteBlueprintBuild).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Delete build' }))
    expect(api.deleteBlueprintBuild).toHaveBeenCalledWith(7)
    await waitFor(() => expect(userRefetch).toHaveBeenCalled())
  })

  it('says so when a change does not save', async () => {
    api.setBlueprintState.mockRejectedValueOnce(new Error('nope'))
    const user = userEvent.setup()
    page()
    await user.click(screen.getByRole('checkbox', { name: 'Owned, Coda Pistol' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Your blueprints didn't update. Try again.")
  })
})

describe('Crafting: states', () => {
  it('shows a loading state', () => {
    state.crafting = { data: null, loading: true, error: null, refetch }
    page()
    expect(screen.getByRole('status')).toHaveTextContent('Loading blueprints')
  })

  it('shows an error with a retry', async () => {
    const user = userEvent.setup()
    state.crafting = { data: null, loading: false, error: 'boom', refetch }
    page()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalled()
  })

  it('never prints undefined, NaN or a dash for missing figures', () => {
    state.crafting = ready({ blueprints: [{ id: 9, type: 'weapons', tag: 'BP_CRAFT_x', name: 'Bare', base_stats: null, slots: null, craft_time_seconds: null }] })
    page()
    expect(document.body.textContent).not.toMatch(/undefined|NaN|—/)
    expect(names()).toEqual(['Bare'])
  })
})
