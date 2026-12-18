import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import LootDB from './LootDB'
import { itemNumbers, featuredItem, readFilters, filterItems, sortItems } from './LootDB/itemFinder'

// The Item Finder list as a Showroom page (UX overhaul plan 21): category
// strip, one FilterBar, tiles or rows, compare, wishlist and collection.

const R = (hash) => ({ hash, width: 2048, height: 2048, view: 'iso' })

const ITEMS = [
  {
    id: 1, uuid: 'w1', name: 'Arrowhead', category: 'weapon', type: 'WeaponPersonal', manufacturer_name: 'Klaus & Werner',
    rarity: 'Rare', weapon_class: 'Sniper', weapon_fire_modes: 'Single', dps: 120.5, effective_range: 120,
    rounds_per_minute: 60, damage_type: 'Physical', has_shops: 1, render: R('a'), render_variants_kind: 'fps_weapon', render_item_key: 'klwe_sniper',
  },
  {
    id: 2, uuid: 'w2', name: 'P4-AR', category: 'weapon', type: 'WeaponPersonal', manufacturer_name: 'Behring',
    rarity: 'Common', weapon_class: 'Assault Rifle', weapon_fire_modes: 'Single,Rapid', dps: 200, effective_range: 50,
    rounds_per_minute: 600, has_containers: 1, render: R('b'), render_variants_kind: 'fps_weapon', render_item_key: 'behr_rifle',
  },
  {
    id: 3, uuid: 'w3', name: 'Gallant', category: 'weapon', type: 'WeaponPersonal', manufacturer_name: 'Klaus & Werner',
    rarity: 'Uncommon', weapon_class: 'Assault Rifle', weapon_fire_modes: 'Rapid', dps: 150, effective_range: 60,
    rounds_per_minute: 500, has_npcs: 1, render: R('c'),
  },
  {
    id: 4, uuid: 'w4', name: 'Coda', category: 'weapon', type: 'WeaponPersonal', manufacturer_name: 'Kastak Arms',
    rarity: 'Epic', weapon_class: 'Pistol', weapon_fire_modes: 'Single', dps: 90, effective_range: 30, rounds_per_minute: 120, render: R('d'),
  },
  {
    id: 5, uuid: 'a1', name: 'Morozov Core', category: 'armour', type: 'Char_Armor_Torso', manufacturer_name: 'Roussimoff Rehabilitation Systems',
    rarity: 'Rare', armour_weight: 'Heavy', resist_physical: 0.7, resist_energy: 0.8, resist_distortion: 0.9, has_shops: 1, render: R('e'),
  },
  {
    id: 6, uuid: 'h1', name: 'Morozov Helmet', category: 'helmet', type: 'Char_Armor_Helmet', manufacturer_name: 'Roussimoff Rehabilitation Systems',
    rarity: 'Rare', armour_weight: 'Heavy', resist_physical: 0.75, resist_energy: 0.8, resist_distortion: 0.9, render: R('f'),
  },
  {
    id: 7, uuid: 'c1', name: 'medpen_curelife_01', category: 'consumable', type: 'FPS_Consumable', manufacturer_name: 'CureLife',
    rarity: 'N/A', heal_amount: 30, render: null,
  },
]

const { state, api } = vi.hoisted(() => ({
  state: { loot: null, session: null, collection: [], wishlist: [], crafted: {}, builds: {} },
  api: {
    toggleLootWishlist: vi.fn(() => Promise.resolve()),
    setLootCollectionQuantity: vi.fn(() => Promise.resolve()),
    setLootWishlistQuantity: vi.fn(() => Promise.resolve()),
    updateBlueprintBuild: vi.fn(() => Promise.resolve()),
  },
}))

const refetch = vi.fn()
const ready = (data) => ({ data, loading: false, error: null, refetch })

vi.mock('../hooks/useAPI', () => ({
  useLoot: () => state.loot,
  useLootCollection: (on) => ready(on ? state.collection : null),
  useLootWishlist: (on) => ready(on ? state.wishlist : null),
  useLootCrafted: (on) => ready(on ? state.crafted : null),
  useLootSavedBuilds: (on) => ready(on ? state.builds : null),
  useLootItem: () => ({ data: null, loading: false, error: null }),
  ...api,
}))

vi.mock('../lib/auth-client', () => ({ useSession: () => ({ data: state.session }) }))

vi.mock('../hooks/useRenderVariants', () => ({
  useRenderVariants: () => ({ variants: [], loading: false, error: null }),
}))

vi.mock('./LootDB/DetailPanel', () => ({
  default: ({ uuid, build, onClose }) => (
    <div role="dialog" aria-label="Item detail">
      <span>panel {uuid} {build ? `build ${build.name}` : 'base'}</span>
      <button type="button" onClick={onClose}>Close panel</button>
    </div>
  ),
}))

function Where() {
  const l = useLocation()
  return <output data-testid="where">{l.pathname + l.search}</output>
}

function page(path = '/loot') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/loot" element={<><LootDB /><Where /></>} />
        <Route path="/loot/:uuid" element={<><LootDB /><Where /></>} />
        <Route path="/loot/:uuid/detail" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

const where = () => screen.getByTestId('where').textContent
const search = () => new URLSearchParams(where().split('?')[1] || '')
const list = () => screen.getByRole('list', { name: 'Items' })
const names = () => within(list()).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
const signIn = () => { state.session = { user: { id: 'u' } } }

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  state.loot = ready(ITEMS)
  state.session = null
  state.collection = []
  state.wishlist = []
  state.crafted = {}
  state.builds = {}
  refetch.mockClear()
  Object.values(api).forEach((f) => f.mockClear())
})

describe('Item Finder: page', () => {
  it('has a page heading and lists every item as a tile by default', () => {
    page()
    expect(screen.getByRole('heading', { level: 1, name: 'Item Finder' })).toBeInTheDocument()
    expect(list().dataset.view).toBe('tiles')
    expect(names()).toEqual(['Arrowhead', 'Coda', 'Gallant', 'Medpen Curelife 01', 'Morozov Core', 'Morozov Helmet', 'P4-AR'])
    expect(screen.getByText('7 items')).toBeInTheDocument()
  })

  it('opens an item on its own detail page, not a slide-over', async () => {
    page('/loot?category=weapon')
    await userEvent.click(within(list()).getByRole('link', { name: /Arrowhead/ }))
    expect(where()).toBe('/loot/w1/detail')
  })

  it('shows a loading state, then an error with a retry', async () => {
    state.loot = { data: null, loading: true, error: null, refetch }
    const { unmount } = page()
    expect(screen.getByText('Loading items')).toBeInTheDocument()
    unmount()

    state.loot = { data: null, loading: false, error: 'boom', refetch }
    page()
    expect(screen.getByRole('alert')).toHaveTextContent("The item list didn't load")
    expect(screen.queryByText('boom')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalled()
  })

  it('never prints undefined or NaN', () => {
    signIn()
    page()
    expect(document.body.textContent).not.toMatch(/undefined|NaN/)
  })

  it('shows each item’s key numbers for its category', () => {
    page('/loot?category=weapon')
    const arrowhead = within(list()).getByRole('link', { name: /Arrowhead/ })
    expect(within(arrowhead).getByText('DPS').nextSibling).toHaveTextContent('120.5')
    expect(arrowhead).toHaveTextContent('Range')
    expect(arrowhead).toHaveTextContent('Klaus & Werner, Rare')
    expect(arrowhead).toHaveTextContent('Found in shops')
  })
})

describe('Item Finder: featured item', () => {
  it('shows a featured item on the first page with no filters', () => {
    page()
    const featured = screen.getByRole('region', { name: 'Featured item' })
    expect(within(featured).getByRole('link')).toHaveAttribute('href', expect.stringMatching(/^\/loot\/\w+\/detail$/))
  })

  it('hides it once a filter or search is set', () => {
    page('/loot?category=weapon')
    expect(screen.queryByRole('region', { name: 'Featured item' })).not.toBeInTheDocument()
  })

  it('picks the same item all day from rare or better items with a render', () => {
    const day = new Date('2026-12-18T05:00:00Z')
    const pick = featuredItem(ITEMS, day)
    expect(['Rare', 'Epic', 'Legendary']).toContain(pick.rarity)
    expect(pick.render).toBeTruthy()
    expect(featuredItem(ITEMS, new Date('2026-12-18T20:00:00Z'))).toBe(pick)
    expect(featuredItem([], day)).toBeNull()
  })
})

describe('Item Finder: renders', () => {
  // Item renders are square and often tall (helmets, glasses): cropping them to
  // fill a wide stage cut the object off, so the whole render is shown.
  it('shows each item and the featured item whole, not cropped', () => {
    page()
    const featured = screen.getByRole('region', { name: 'Featured item' })
    expect(within(featured).getByRole('img').className).toContain('object-contain')
    for (const img of within(list()).getAllByRole('img')) expect(img.className).toContain('object-contain')
  })
})

describe('Item Finder: category strip', () => {
  it('filters by category and keeps it in the address', async () => {
    page()
    const strip = screen.getByRole('group', { name: 'Category' })
    const weapons = within(strip).getByRole('button', { name: /Weapons/ })
    expect(weapons).toHaveTextContent('4')
    await userEvent.click(weapons)
    expect(search().get('category')).toBe('weapon')
    expect(weapons).toHaveAttribute('aria-pressed', 'true')
    expect(names()).toEqual(['Arrowhead', 'Coda', 'Gallant', 'P4-AR'])
  })

  it('counts helmets as armour', () => {
    page('/loot?category=armour')
    expect(names()).toEqual(['Morozov Core', 'Morozov Helmet'])
  })

  it('still reads the old cat= address', () => {
    page('/loot?cat=consumable')
    expect(names()).toEqual(['Medpen Curelife 01'])
  })
})

describe('Item Finder: filters', () => {
  it('filters by maker, rarity and source from one FilterBar', async () => {
    page()
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Maker' }), 'Klaus & Werner')
    expect(search().get('brand')).toBe('Klaus & Werner')
    expect(names()).toEqual(['Arrowhead', 'Gallant'])

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Rarity' }), 'Rare')
    expect(search().get('rarities')).toBe('Rare')
    expect(names()).toEqual(['Arrowhead'])

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Rarity' }), '')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Found in' }), 'npcs')
    expect(search().get('sources')).toBe('npcs')
    expect(names()).toEqual(['Gallant'])
  })

  it('offers the category’s own sub-type filters', async () => {
    page('/loot?category=weapon')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'Assault Rifle')
    expect(search().get('f_weapon_type')).toBe('Assault Rifle')
    expect(names()).toEqual(['Gallant', 'P4-AR'])
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Fire mode' }), 'Single')
    expect(names()).toEqual(['P4-AR'])
  })

  it('keeps older links with several values or exclusions working', () => {
    page('/loot?rarities=Rare,Epic&category=weapon&fx_weapon_type=Pistol')
    expect(names()).toEqual(['Arrowhead'])
    expect(screen.getByRole('combobox', { name: 'Rarity' })).toHaveDisplayValue('2 chosen')
    expect(screen.getByRole('combobox', { name: 'Type' })).toHaveDisplayValue('Not Pistol')
  })

  it('offers a set filter once a maker has more than one set', async () => {
    state.loot = ready([...ITEMS, { ...ITEMS[4], id: 8, uuid: 'a2', name: 'Novikov Core' }])
    page('/loot?brand=Roussimoff%20Rehabilitation%20Systems')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Set' }), 'Novikov')
    expect(search().get('set')).toBe('Novikov')
    expect(names()).toEqual(['Novikov Core'])
  })

  it('has no set filter for a maker with one set', () => {
    page('/loot?brand=Roussimoff%20Rehabilitation%20Systems')
    expect(screen.queryByRole('combobox', { name: 'Set' })).not.toBeInTheDocument()
  })

  it('searches by name and maker', async () => {
    page()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search items' }), 'klaus')
    expect(search().get('q')).toBe('klaus')
    expect(names()).toEqual(['Arrowhead', 'Gallant'])
  })

  it('shows an empty state that clears the filters', async () => {
    page('/loot?category=weapon&q=zzz')
    expect(screen.getByText('No items match')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(where()).toBe('/loot')
  })

  it('only offers the collection filter when signed in', async () => {
    page()
    expect(screen.queryByRole('combobox', { name: 'Show' })).not.toBeInTheDocument()
  })

  it('filters to the wishlist when signed in', async () => {
    signIn()
    state.wishlist = [{ uuid: 'w4', name: 'Coda', wishlist_quantity: 1, locations: {} }]
    page()
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Show' }), 'wishlisted')
    expect(search().get('show')).toBe('wishlisted')
    expect(names()).toEqual(['Coda'])
  })
})

describe('Item Finder: sort, view and pages', () => {
  it('sorts by DPS in the weapon category', async () => {
    page('/loot?category=weapon')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort by' }), 'dps')
    expect(search().get('sort')).toBe('dps')
    expect(names()).toEqual(['P4-AR', 'Gallant', 'Arrowhead', 'Coda'])
  })

  it('does not offer DPS outside weapons', () => {
    page('/loot?category=armour')
    const sort = screen.getByRole('combobox', { name: 'Sort by' })
    expect(within(sort).queryByRole('option', { name: 'DPS' })).not.toBeInTheDocument()
    expect(within(sort).getByRole('option', { name: 'Resistance' })).toBeInTheDocument()
  })

  it('switches to rows and keeps the old view=list address', async () => {
    page()
    await userEvent.click(screen.getByRole('radio', { name: 'Rows' }))
    expect(search().get('view')).toBe('list')
    expect(list().dataset.view).toBe('rows')
  })

  it('pages through long lists', async () => {
    state.loot = ready(Array.from({ length: 65 }, (_, i) => ({
      id: 100 + i, uuid: `p${i}`, name: `Pen ${String(i).padStart(2, '0')}`, category: 'consumable', rarity: 'Common', heal_amount: 10,
    })))
    page()
    expect(names()).toHaveLength(60)
    await userEvent.click(screen.getByRole('button', { name: /next/i }))
    expect(search().get('page')).toBe('2')
    expect(names()).toHaveLength(5)
  })
})

describe('Item Finder: compare', () => {
  it('compares up to three items of one category', async () => {
    page('/loot?category=weapon')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Compare Arrowhead' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Compare Coda' }))
    expect(screen.getByText('2 of 3 chosen to compare')).toHaveAttribute('role', 'status')
    expect(search().get('cmp')).toBe('w1,w4')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Compare Gallant' }))
    expect(screen.getByRole('checkbox', { name: 'Compare P4-AR' })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: 'Compare' }))
    const dialog = screen.getByRole('dialog', { name: 'Compare weapons' })
    const table = within(dialog).getByRole('table', { name: 'Comparison' })
    const dps = within(table).getByRole('row', { name: /DPS/ })
    expect(dps).toHaveTextContent('best')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove Coda from the comparison' }))
    expect(search().get('cmp')).toBe('w1,w3')
  })

  it('only lets items of the first chosen category join', () => {
    page('/loot?cmp=w1')
    expect(screen.getByRole('checkbox', { name: 'Compare Morozov Core' })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'Compare Coda' })).toBeEnabled()
    expect(screen.getByText(/Compare works within one category/)).toBeInTheDocument()
  })

  it('clears the comparison', async () => {
    page('/loot?cmp=w1,w2')
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(search().get('cmp')).toBeNull()
  })
})

describe('Item Finder: signed in', () => {
  it('has no wishlist or collection controls when signed out', () => {
    page()
    expect(screen.queryByRole('button', { name: /wishlist/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /Collected/ })).not.toBeInTheDocument()
  })

  it('adds an item to the wishlist', async () => {
    signIn()
    page('/loot?category=weapon')
    const add = screen.getByRole('button', { name: 'Add Arrowhead to your wishlist' })
    expect(add).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(add)
    expect(api.toggleLootWishlist).toHaveBeenCalledWith('w1', false)
  })

  it('counts an item collected', async () => {
    signIn()
    state.collection = [{ loot_uuid: 'w1', quantity: 2 }]
    page('/loot?category=weapon')
    const group = screen.getByRole('group', { name: 'Collected, Arrowhead' })
    expect(group).toHaveTextContent('2')
    await userEvent.click(within(group).getByRole('button', { name: 'One more, Collected, Arrowhead' }))
    expect(api.setLootCollectionQuantity).toHaveBeenCalledWith('w1', 3)
  })

  it('shows your collection and a shopping list for the wishlist', async () => {
    signIn()
    state.collection = [{ loot_uuid: 'w1', quantity: 1 }]
    state.wishlist = [{ uuid: 'w4', name: 'Coda', wishlist_quantity: 1, locations: { shops: [{ shop_name: 'Center Mass', location_label: 'Area18' }] } }]
    page()
    const yours = screen.getByRole('region', { name: 'Your collection' })
    expect(yours).toHaveTextContent('1')
    expect(yours).toHaveTextContent('of 7')
    await userEvent.click(within(yours).getByRole('button', { name: 'Shopping list' }))
    const dialog = screen.getByRole('dialog', { name: 'Shopping list' })
    expect(within(dialog).getByRole('heading', { name: 'Shops' })).toBeInTheDocument()
    expect(dialog).toHaveTextContent('Center Mass')
  })

  it('says so when a change fails', async () => {
    signIn()
    api.toggleLootWishlist.mockImplementationOnce(() => Promise.reject(new Error('nope')))
    page('/loot?category=weapon')
    await userEvent.click(screen.getByRole('button', { name: 'Add Arrowhead to your wishlist' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Your wishlist didn't update")
  })
})

describe('Item Finder: saved builds', () => {
  const builds = { w1: [{ id: 9, name: 'Full Send', crafted: 1, blueprintId: 4, multipliers: {} }] }

  it('lists a saved build and opens it in the build panel', async () => {
    signIn()
    state.builds = builds
    page('/loot?category=weapon')
    const tile = within(list()).getByRole('link', { name: /Full Send/ })
    expect(tile).toHaveTextContent('Your build of Arrowhead')
    await userEvent.click(tile)
    expect(search().get('build')).toBe('9')
    expect(screen.getByRole('dialog', { name: 'Item detail' })).toHaveTextContent('panel w1 build Full Send')
    await userEvent.click(screen.getByRole('button', { name: 'Close panel' }))
    expect(search().get('build')).toBeNull()
  })

  it('counts builds made', async () => {
    signIn()
    state.builds = builds
    page('/loot?category=weapon')
    await userEvent.click(screen.getByRole('button', { name: 'One more, Made, Full Send' }))
    expect(api.updateBlueprintBuild).toHaveBeenCalledWith(9, { craftedQuantity: 2 })
  })
})

describe('Item Finder: older addresses', () => {
  it('still opens /loot/:uuid in the panel until the detail page replaces it', async () => {
    page('/loot/a1')
    expect(screen.getByRole('dialog', { name: 'Item detail' })).toHaveTextContent('panel a1 base')
    await userEvent.click(screen.getByRole('button', { name: 'Close panel' }))
    expect(where()).toBe('/loot')
  })
})

describe('itemFinder helpers', () => {
  it('reads filters from the address, old keys included', () => {
    const f = readFilters(new URLSearchParams('cat=weapon&rarities=Rare,Epic&view=list&f_weapon_type=SMG&fx_fire_mode=Beam'))
    expect(f.category).toBe('weapon')
    expect(f.rarities).toEqual(['Rare', 'Epic'])
    expect(f.view).toBe('rows')
    expect(f.dims.weapon_type.inc).toEqual(['SMG'])
    expect(f.dims.fire_mode.exc).toEqual(['Beam'])
  })

  it('gives key numbers per category and leaves out missing ones', () => {
    expect(itemNumbers(ITEMS[0])).toEqual([
      { label: 'DPS', value: '120.5' },
      { label: 'Range', value: '120', unit: 'm' },
      { label: 'Fire rate', value: '60', unit: 'rpm' },
    ])
    expect(itemNumbers(ITEMS[4])).toEqual([
      { label: 'Physical', value: '30%' },
      { label: 'Energy', value: '20%' },
      { label: 'Distortion', value: '10%' },
    ])
    expect(itemNumbers({ ...ITEMS[0], dps: null, effective_range: NaN })).toEqual([{ label: 'Fire rate', value: '60', unit: 'rpm' }])
    expect(itemNumbers({ category: 'prop' })).toEqual([])
  })

  it('filters and sorts without touching the input', () => {
    const f = readFilters(new URLSearchParams('category=weapon&sort=range'))
    const out = sortItems(filterItems(ITEMS, f, {}), f.sort)
    expect(out.map((i) => i.uuid)).toEqual(['w1', 'w3', 'w2', 'w4'])
    expect(ITEMS[0].uuid).toBe('w1')
  })
})
