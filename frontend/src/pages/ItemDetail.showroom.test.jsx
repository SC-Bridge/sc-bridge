import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import ItemDetail from './LootDB/ItemDetail'
import LootItemRedirect from './LootDB/LootItemRedirect'

// Item detail as a Showroom page (UX overhaul plan 22): one detail view per
// item on the shared layout, armour resistances as six large numbers, and
// every place, shop, NPC, mission and blueprint as a link to its own page.

const R = { hash: 'abc', width: 2048, height: 2048, view: 'iso' }

const ARMOUR = {
  id: 5, uuid: 'a1', name: 'Morozov Core', category: 'armour', type: 'Char_Armor_Torso', rarity: 'Rare',
  manufacturer_name: 'Roussimoff Rehabilitation Systems', class_name: 'rrs_morozov_core',
  render: R, render_variants_kind: 'fps_armour', render_item_key: 'rrs_morozov_core',
  item_details: {
    name: 'Morozov Core', size: 1, grade: 'A', description: 'Heavy core.\\nRated to -20Â°C.',
    resist_physical: 0.3, resist_energy: 0.5, resist_distortion: 0.9, resist_thermal: 0.75, resist_biochemical: 0.8, resist_stun: 1,
    ir_emission: 1.2, storage_capacity: 180000,
  },
  locations: {
    containers: [
      ...Array.from({ length: 9 }, (_, i) => ({ location_key: `Place${i}`, container_type: 'Armour Large', per_container: 0.01 * (i + 1) })),
    ],
    shops: [
      { shop_name: 'Cubby Blast', shop_slug: 'cubby-blast-area18', location_label: 'Area 18', buy_price: 1326, price_source: 'uex', uex_date_modified: null },
    ],
    npcs: [{ faction: 'Civilian', faction_code: 'civilian', actor: 'SLoadoutAssortment.Frontier_Guard_01' }],
    contracts: [{ guild: 'Hurston Dynamics', contract_name: 'Hurston Dynamics' }],
  },
  blueprints: [{ id: 7, craft_time_seconds: 150 }],
}

const WEAPON = {
  id: 1, uuid: 'w1', name: 'Arrowhead', category: 'weapon', type: 'WeaponPersonal', rarity: 'Rare',
  manufacturer_name: 'Klaus & Werner', render: R,
  item_details: {
    dps: 120.5, damage: 60, rounds_per_minute: 120, effective_range: 120, damage_type: 'Physical',
    fire_modes: ['Single'], magazine_name: 'Arrowhead Magazine', magazine_size: 10, magazine_loot_uuid: 'm1',
  },
  locations: { containers: [], shops: [], npcs: [], contracts: [] },
  blueprints: [{ id: 4, craft_time_seconds: 60 }],
}

const MEDPEN = {
  id: 7, uuid: 'c1', name: 'medpen_curelife_01', category: 'consumable', type: 'FPS_Consumable', render: null,
  item_details: { heal_amount: 30, effects: [{ effect_key: 'Health', magnitude: 30, duration_seconds: 5 }] },
  locations: { containers: [], shops: [], npcs: [], contracts: [] },
}

const { state, api } = vi.hoisted(() => ({
  state: { item: null, session: null, collection: [], wishlist: [], crafted: {}, builds: {} },
  api: {
    toggleLootWishlist: vi.fn(() => Promise.resolve()),
    setLootCollectionQuantity: vi.fn(() => Promise.resolve()),
    updateBlueprintBuild: vi.fn(() => Promise.resolve()),
    reportItemPrice: vi.fn(() => Promise.resolve()),
  },
}))

const refetch = vi.fn()
const ready = (data) => ({ data, loading: false, error: null, errorStatus: null, refetch })

vi.mock('../hooks/useAPI', () => ({
  useLootItem: () => state.item,
  useLootCollection: (on) => ready(on ? state.collection : null),
  useLootWishlist: (on) => ready(on ? state.wishlist : null),
  useLootCrafted: (on) => ready(on ? state.crafted : null),
  useLootSavedBuilds: (on) => ready(on ? state.builds : null),
  useShopList: () => ready([
    { id: 11, name: 'cubby_blast_a18', display_name: 'Cubby Blast', location_label: 'Area 18' },
    { id: 12, name: 'garrity', display_name: 'Garrity Defense', location_label: 'Lorville' },
  ]),
  ...api,
}))

vi.mock('../lib/auth-client', () => ({ useSession: () => ({ data: state.session }) }))

vi.mock('../hooks/useRenderVariants', () => ({
  useRenderVariants: () => ({ variants: [], loading: false, error: null }),
}))

function Where() {
  const l = useLocation()
  return <output data-testid="where">{l.pathname + l.search}</output>
}

function page(path = '/loot/a1/detail') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/loot/:uuid/detail" element={<><ItemDetail /><Where /></>} />
        <Route path="/loot/:uuid" element={<LootItemRedirect />} />
      </Routes>
    </MemoryRouter>,
  )
}

const where = () => screen.getByTestId('where').textContent
const signIn = () => { state.session = { user: { id: 'u' } } }
const section = (name) => screen.getByRole('region', { name })

beforeEach(() => {
  state.item = ready(ARMOUR)
  state.session = null
  state.collection = []
  state.wishlist = []
  state.crafted = {}
  state.builds = {}
  refetch.mockClear()
  Object.values(api).forEach((f) => f.mockClear())
})

describe('Item detail: page', () => {
  it('names the item on the shared detail layout, with where it sits', () => {
    page()
    expect(screen.getByRole('heading', { level: 1, name: 'Morozov Core' })).toBeInTheDocument()
    expect(screen.getByText('Roussimoff Rehabilitation Systems')).toBeInTheDocument()
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Item Finder' })).toHaveAttribute('href', '/loot')
    expect(within(crumbs).getByRole('link', { name: 'Armour' })).toHaveAttribute('href', '/loot?category=armour')
  })

  it('shows armour’s six resistances as six large numbers', () => {
    page()
    const numbers = within(section('Item summary')).getAllByRole('definition')
    expect(numbers.map((d) => d.textContent)).toEqual(['70%', '50%', '10%', '25%', '20%', '0%'])
    for (const label of ['Physical', 'Energy', 'Distortion', 'Thermal', 'Biochemical', 'Stun']) {
      expect(within(section('Item summary')).getByText(label)).toBeInTheDocument()
    }
  })

  it('shows the whole render, not cropped', () => {
    page()
    expect(screen.getByRole('img', { name: 'Morozov Core' }).className).toMatch(/(^|\s)object-contain(\s|$)/)
  })

  it('repairs the stored description', () => {
    page()
    expect(screen.getByText(/Rated to -20°C\./)).toBeInTheDocument()
  })

  it('groups the other stats under headings', () => {
    state.item = ready(WEAPON)
    page('/loot/w1/detail')
    const stats = section('Stats')
    expect(within(stats).getByRole('heading', { name: 'Combat' })).toBeInTheDocument()
    expect(within(stats).getByText('Damage type')).toBeInTheDocument()
  })

  it('links the magazine to its own detail page', () => {
    state.item = ready(WEAPON)
    page('/loot/w1/detail')
    expect(screen.getByRole('link', { name: /Arrowhead Magazine/ })).toHaveAttribute('href', '/loot/m1/detail')
  })

  it('lists a consumable’s effects', () => {
    state.item = ready(MEDPEN)
    page('/loot/c1/detail')
    expect(within(section('Stats')).getByText('30 for 5 s')).toBeInTheDocument()
  })

  it('shows a loading state, then an error with a retry', async () => {
    state.item = { data: null, loading: true, error: null, refetch }
    const { unmount } = page()
    expect(screen.getByText('Loading item').closest('[role="status"]')).toBeInTheDocument()
    unmount()
    state.item = { data: null, loading: false, error: 'boom', errorStatus: 500, refetch }
    page()
    await userEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(refetch).toHaveBeenCalled()
  })

  it('says so when there is no such item', () => {
    state.item = { data: null, loading: false, error: 'Not found', errorStatus: 404, refetch }
    page('/loot/nope/detail')
    expect(screen.getByRole('heading', { name: 'Item not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All items' })).toHaveAttribute('href', '/loot')
  })

  it('never prints undefined or NaN', () => {
    state.item = ready({ ...WEAPON, item_details: { dps: NaN, damage: undefined, damage_type: null } })
    page('/loot/w1/detail')
    expect(document.body.textContent).not.toMatch(/undefined|NaN/)
  })
})

describe('Item detail: related pages', () => {
  it('links each place, best chance first, and holds back a long list', async () => {
    page()
    const places = screen.getByRole('list', { name: 'Places' })
    const links = within(places).getAllByRole('link')
    expect(links).toHaveLength(5)
    expect(links[0]).toHaveAttribute('href', '/poi/Place8')
    await userEvent.click(within(section('Where it drops')).getByRole('button', { name: 'Show all 9' }))
    expect(within(places).getAllByRole('link')).toHaveLength(9)
  })

  it('links each shop with its price', () => {
    page()
    const shop = within(section('Where to buy')).getByRole('link', { name: /Cubby Blast/ })
    expect(shop).toHaveAttribute('href', '/poi/shop/cubby-blast-area18')
    expect(shop).toHaveTextContent('1,326 aUEC')
  })

  it('links the NPCs that carry it and the missions that give it', () => {
    page()
    const drops = section('Where it drops')
    expect(within(drops).getByRole('link', { name: /Civilian/ })).toHaveAttribute(
      'href', '/npc-loadouts?faction=civilian&loadout=SLoadoutAssortment.Frontier_Guard_01',
    )
    expect(within(drops).getByRole('link', { name: /Hurston Dynamics/ })).toHaveAttribute(
      'href', '/missions?view=all&guild=Hurston%20Dynamics',
    )
  })

  it('links the blueprint that makes it', () => {
    page()
    const made = within(section('Crafting')).getByRole('link', { name: /Morozov Core blueprint/ })
    expect(made).toHaveAttribute('href', '/crafting/7')
    expect(made).toHaveTextContent('2 min 30 s')
  })

  it('says where nothing is known', () => {
    state.item = ready(WEAPON)
    page('/loot/w1/detail')
    expect(within(section('Where to buy')).getByText(/No shop is known to sell this/)).toBeInTheDocument()
  })
})

describe('Item detail: report a price', () => {
  it('asks a signed-out player to sign in', () => {
    page()
    expect(within(section('Where to buy')).getByRole('link', { name: 'Sign in to report a price' })).toHaveAttribute('href', '/login')
  })

  it('reports a price at a chosen shop', async () => {
    signIn()
    page()
    await userEvent.click(screen.getByRole('button', { name: 'Report a price' }))
    const dialog = screen.getByRole('dialog', { name: 'Report a price' })
    await userEvent.type(within(dialog).getByRole('searchbox', { name: 'Find a shop' }), 'garr')
    await userEvent.click(within(dialog).getByRole('button', { name: /Garrity Defense/ }))
    await userEvent.type(within(dialog).getByRole('spinbutton', { name: 'Buy price (aUEC)' }), '1500')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send report' }))
    expect(api.reportItemPrice).toHaveBeenCalledWith('a1', { shopId: 12, buyPrice: 1500, sellPrice: null })
    expect(refetch).toHaveBeenCalled()
  })

  it('cannot be sent without a shop and a price', async () => {
    signIn()
    page()
    await userEvent.click(screen.getByRole('button', { name: 'Report a price' }))
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Send report' })).toBeDisabled()
  })
})

describe('Item detail: signed in', () => {
  it('has no wishlist or collection controls when signed out', () => {
    page()
    expect(screen.queryByRole('button', { name: /wishlist/i })).toBeNull()
    expect(screen.queryByRole('group', { name: /Collected/ })).toBeNull()
  })

  it('adds the item to the wishlist and counts it collected', async () => {
    signIn()
    page()
    const wish = screen.getByRole('button', { name: 'Add to wishlist' })
    expect(wish).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(wish)
    expect(api.toggleLootWishlist).toHaveBeenCalledWith('a1', false)
    await userEvent.click(screen.getByRole('button', { name: 'One more, Collected, Morozov Core' }))
    expect(api.setLootCollectionQuantity).toHaveBeenCalledWith('a1', 1)
  })

  it('shows how many the player crafted', () => {
    signIn()
    state.crafted = { a1: 3 }
    page()
    expect(screen.getByText('You have crafted 3.')).toBeInTheDocument()
  })
})

describe('Item detail: saved builds', () => {
  const builds = { w1: [{ id: 9, name: 'Full Send', crafted: 1, blueprintId: 4, multipliers: { weapon_damage: 2 } }] }

  it('shows a saved build with its tuned numbers', () => {
    signIn()
    state.item = ready(WEAPON)
    state.builds = builds
    page('/loot/w1/detail?build=9')
    expect(screen.getByRole('heading', { level: 1, name: 'Full Send' })).toBeInTheDocument()
    expect(screen.getByText('Your build of Arrowhead')).toBeInTheDocument()
    const numbers = within(section('Item summary')).getAllByRole('definition').map((d) => d.textContent)
    expect(numbers).toContain('241')
    expect(screen.getByRole('link', { name: 'Open in Quality Sim' })).toHaveAttribute('href', '/crafting/4?tab=quality&build=9')
    expect(screen.queryByRole('region', { name: 'Where to buy' })).toBeNull()
  })

  it('counts builds made', async () => {
    signIn()
    state.item = ready(WEAPON)
    state.builds = builds
    page('/loot/w1/detail?build=9')
    await userEvent.click(screen.getByRole('button', { name: 'One more, Made, Full Send' }))
    expect(api.updateBlueprintBuild).toHaveBeenCalledWith(9, { craftedQuantity: 2 })
  })

  it('shows the base item when the build is not the player’s', () => {
    state.item = ready(WEAPON)
    page('/loot/w1/detail?build=9')
    expect(screen.getByRole('heading', { level: 1, name: 'Arrowhead' })).toBeInTheDocument()
  })
})

describe('Item detail: older addresses', () => {
  it('sends /loot/:uuid to its detail page, keeping the query', () => {
    page('/loot/a1?patch=4.10')
    expect(where()).toBe('/loot/a1/detail?patch=4.10')
  })
})
