import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter } from 'react-router-dom'
import { ComponentsTab, WeaponsTab } from './LoadoutTabs'
import PaintsTab from './PaintsTab'
import SalvageTab from './SalvageTab'

// Ship detail tabs as Showroom pieces (UX overhaul plan 16b): Components,
// Weapons, Paints and Salvage.

const { state } = vi.hoisted(() => ({ state: {} }))

vi.mock('../../hooks/useAPI', () => ({
  useShipLoadout: () => state.loadout,
  useShipModules: () => state.modules,
  useOwnedModules: () => ({ data: [] }),
  useShipPaints: () => state.paints,
  useOwnedPaints: () => state.owned,
  useShipSalvage: () => state.salvage,
}))

const ok = (data) => ({ data, loading: false, error: null, errorStatus: null, refetch: vi.fn() })

const POWER = { port_id: 1, parent_port_id: null, port_name: 'hardpoint_power_plant_01', category_label: 'Power', port_type: 'power', size_min: 3, size_max: 3, component_name: 'Reliance', component_size: 3, grade: '2', component_class: 'Civilian', manufacturer_name: 'Juno Starwerk', power_output: 23, render: { hash: 'p1' } }
const POWER_EMPTY = { port_id: 2, parent_port_id: null, port_name: 'hardpoint_power_plant_02', category_label: 'Power', port_type: 'power', size_min: 3, size_max: 3, component_name: null }
const COOLER = { port_id: 3, parent_port_id: null, port_name: 'hardpoint_cooler_01', category_label: 'Coolers', port_type: 'cooler', size_min: 2, size_max: 2, component_name: 'Polar', component_size: 2, cooling_rate: 650, manufacturer_name: 'J-Span' }
const TURRET = { port_id: 10, parent_port_id: null, port_name: 'hardpoint_turret_top', category_label: 'Turrets', port_type: 'turret', size_min: 4, size_max: 4, component_name: 'Top turret', component_size: 4 }
const TURRET_GUN = { port_id: 11, parent_port_id: 10, port_name: 'hardpoint_gun_left', category_label: 'Weapons', port_type: 'weapon', size_min: 3, size_max: 3, component_name: 'Attrition-3', component_size: 3, dps: 410.5, damage_type: 'Energy' }
const NOSE_GUN = { port_id: 12, parent_port_id: null, port_name: 'hardpoint_nose', category_label: 'Weapons', port_type: 'weapon', size_min: 2, size_max: 2, component_name: 'CF-227', component_size: 2, dps: 300 }

const PAINTS = [
  { id: 2, slug: 'carrack-red', name: 'Carrack Red Rooster', description: 'Red.', is_default: 0, render: { hash: 'r2' } },
  { id: 1, slug: 'standard-anvl-carrack', name: 'Anvil Carrack Standard', description: 'As it comes.', is_default: 1, is_standard: 1, render: { hash: 'r1' } },
  { id: 3, slug: 'carrack-copernicus', name: 'Carrack Copernicus', is_default: 0, render: null },
]

beforeEach(() => {
  state.loadout = ok([POWER, POWER_EMPTY, COOLER, TURRET, TURRET_GUN, NOSE_GUN])
  state.modules = { data: [] }
  state.paints = ok(PAINTS)
  state.owned = { ownedSet: new Set([2]) }
  state.salvage = ok({ variants: [{ variant_type: 'derelict_salvage' }, { variant_type: 'boarded' }] })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

const inRouter = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>)

describe('Components tab', () => {
  it('groups fitted components by category, with how many ports are filled', () => {
    inRouter(<ComponentsTab slug="anvl-carrack" />)
    const power = screen.getByRole('region', { name: 'Power' })
    expect(within(power).getByText('1 of 2 fitted')).toBeInTheDocument()
    expect(within(power).getByRole('button', { name: /Reliance/ })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Coolers' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Weapons' })).toBeNull()
  })

  it('hides empty ports until asked', async () => {
    const user = userEvent.setup()
    inRouter(<ComponentsTab slug="anvl-carrack" />)
    const power = screen.getByRole('region', { name: 'Power' })
    expect(within(power).queryByText('Empty')).toBeNull()
    await user.click(within(power).getByRole('button', { name: 'Show 1 empty port' }))
    expect(within(power).getByText('Empty')).toBeInTheDocument()
    expect(within(power).getByRole('button', { name: 'Hide 1 empty port' })).toBeInTheDocument()
  })

  it('shows size, grade, class, maker and a key stat in the row', () => {
    inRouter(<ComponentsTab slug="anvl-carrack" />)
    const row = screen.getByRole('button', { name: /Reliance/ })
    expect(row).toHaveTextContent('Size 3')
    expect(row).toHaveTextContent('Grade 2')
    expect(row).toHaveTextContent('Civilian')
    expect(row).toHaveTextContent('Juno Starwerk')
    expect(row).toHaveTextContent('Output 23')
  })

  it('opens the component in a sheet with its facts', async () => {
    const user = userEvent.setup()
    inRouter(<ComponentsTab slug="anvl-carrack" />)
    await user.click(screen.getByRole('button', { name: /Reliance/ }))
    const sheet = screen.getByRole('dialog', { name: 'Reliance' })
    expect(within(sheet).getByText('Power output')).toBeInTheDocument()
    expect(within(sheet).getByText('23')).toBeInTheDocument()
    expect(within(sheet).getByRole('img', { name: 'Reliance' })).toHaveAttribute('src', 'https://renders.scbridge.app/p1/512.webp')
    await user.click(within(sheet).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('links to the loadout planner', () => {
    inRouter(<ComponentsTab slug="anvl-carrack" />)
    expect(screen.getByRole('link', { name: 'Customise loadout' })).toHaveAttribute('href', '/loadout/anvl-carrack')
  })

  it('shows the ship modules', () => {
    state.modules = { data: [{ id: 1, uuid: 'm1', port_name: 'hardpoint_front_module', display_name: 'Front Module', is_default: 1 }] }
    inRouter(<ComponentsTab slug="anvl-carrack" />)
    expect(screen.getByRole('heading', { name: 'Modules' })).toBeInTheDocument()
  })

  it('says so when the ship has no component data', () => {
    state.loadout = ok([NOSE_GUN])
    inRouter(<ComponentsTab slug="x" />)
    expect(screen.getByRole('heading', { name: 'No component data yet' })).toBeInTheDocument()
  })

  it('shows a retry, not the raw error, when the loadout fails', async () => {
    const user = userEvent.setup()
    state.loadout = { data: null, loading: false, error: 'Internal Server Error', errorStatus: 500, refetch: vi.fn() }
    inRouter(<ComponentsTab slug="x" />)
    const alert = screen.getByRole('alert')
    expect(alert.textContent).not.toContain('Internal Server Error')
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(state.loadout.refetch).toHaveBeenCalled()
  })

  it('shows a list skeleton while loading', () => {
    state.loadout = { data: null, loading: true, error: null, refetch: vi.fn() }
    inRouter(<ComponentsTab slug="x" />)
    expect(screen.getByRole('status')).toHaveAttribute('data-shape', 'list')
  })
})

describe('Weapons tab', () => {
  it('nests turret weapons under their turret', () => {
    inRouter(<WeaponsTab slug="anvl-carrack" />)
    const turrets = screen.getByRole('region', { name: 'Turrets' })
    expect(within(turrets).getByRole('button', { name: /Attrition-3/ })).toBeInTheDocument()
    const weapons = screen.getByRole('region', { name: 'Weapons' })
    expect(within(weapons).getByRole('button', { name: /CF-227/ })).toBeInTheDocument()
    expect(within(weapons).queryByText('Attrition-3')).toBeNull()
  })

  it('hides empty turret mounts with the other empty ports', async () => {
    const user = userEvent.setup()
    const emptyMount = { port_id: 13, parent_port_id: 10, port_name: 'hardpoint_gun_right', category_label: 'Weapons', port_type: 'weapon', size_min: 3, size_max: 3, component_name: null }
    state.loadout = ok([TURRET, TURRET_GUN, emptyMount])
    inRouter(<WeaponsTab slug="x" />)
    const turrets = screen.getByRole('region', { name: 'Turrets' })
    expect(within(turrets).queryByText('Empty')).toBeNull()
    await user.click(within(turrets).getByRole('button', { name: 'Show 1 empty port' }))
    expect(within(turrets).getByText('Empty')).toBeInTheDocument()
  })

  it('says so when the ship has no weapons', () => {
    state.loadout = ok([POWER])
    inRouter(<WeaponsTab slug="x" />)
    expect(screen.getByRole('heading', { name: 'No weapon hardpoints' })).toBeInTheDocument()
  })
})

describe('Paints tab', () => {
  it('shows every paint as a tile linking to its page, the default first', () => {
    inRouter(<PaintsTab slug="anvl-carrack" isAuthed={false} />)
    const list = screen.getByRole('list', { name: 'Paints' })
    const links = within(list).getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/paints/standard-anvl-carrack', '/paints/carrack-red', '/paints/carrack-copernicus'])
    expect(list).toHaveAttribute('data-view', 'tiles')
    expect(screen.getByText('3 paints')).toBeInTheDocument()
  })

  it('falls back to the RSI image for a paint with no render', () => {
    state.paints = ok([{ id: 9, slug: 'mustang-delta', name: 'Mustang Delta Livery', render: null, image_url_medium: 'https://media.robertsspaceindustries.com/x/store_small.jpg' }])
    inRouter(<PaintsTab slug="x" isAuthed={false} />)
    expect(screen.getByRole('img', { name: 'Mustang Delta Livery' })).toHaveAttribute('src', 'https://media.robertsspaceindustries.com/x/store_small.jpg')
  })

  it('switches to rows', async () => {
    const user = userEvent.setup()
    inRouter(<PaintsTab slug="anvl-carrack" isAuthed={false} />)
    await user.click(screen.getByRole('radio', { name: 'Rows' }))
    expect(screen.getByRole('list', { name: 'Paints' })).toHaveAttribute('data-view', 'rows')
  })

  it('says which paints you own when signed in', () => {
    inRouter(<PaintsTab slug="anvl-carrack" isAuthed />)
    expect(screen.getByText('3 paints, 1 owned')).toBeInTheDocument()
    const red = screen.getByRole('link', { name: /Carrack Red Rooster/ })
    expect(red).toHaveTextContent('Owned')
    expect(screen.getByRole('link', { name: /Carrack Copernicus/ })).toHaveTextContent('Not collected')
    expect(screen.getByRole('link', { name: /Anvil Carrack Standard/ })).toHaveTextContent('Default')
  })

  it('says so when the ship has no paints', () => {
    state.paints = ok([])
    inRouter(<PaintsTab slug="x" isAuthed={false} />)
    expect(screen.getByRole('heading', { name: 'No paints yet' })).toBeInTheDocument()
  })

  it('shows a retry when paints fail', () => {
    state.paints = { data: null, loading: false, error: 'boom', errorStatus: 500, refetch: vi.fn() }
    inRouter(<PaintsTab slug="x" isAuthed={false} />)
    expect(within(screen.getByRole('alert')).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

describe('Salvage tab', () => {
  it('names the encounters in words and lists what can be stripped', () => {
    inRouter(<SalvageTab slug="anvl-carrack" />)
    const encounters = screen.getByRole('region', { name: 'Where to find it' })
    expect(within(encounters).getByText('Derelict (salvage)')).toBeInTheDocument()
    expect(within(encounters).getByText('Boarded (mission)')).toBeInTheDocument()
    const parts = screen.getByRole('list', { name: 'Salvageable components' })
    expect(within(parts).getAllByRole('listitem')).toHaveLength(5)
    expect(within(parts).getByText('Reliance')).toBeInTheDocument()
    expect(screen.queryByText(/undefined|NaN/)).toBeNull()
  })

  it('says so when there is no salvage data, including a 404', () => {
    state.salvage = { data: null, loading: false, error: 'Not found', errorStatus: 404, refetch: vi.fn() }
    inRouter(<SalvageTab slug="x" />)
    expect(screen.getByRole('heading', { name: 'No salvage data yet' })).toBeInTheDocument()
  })

  it('shows a retry when salvage fails', () => {
    state.salvage = { data: null, loading: false, error: 'boom', errorStatus: 500, refetch: vi.fn() }
    inRouter(<SalvageTab slug="x" />)
    expect(within(screen.getByRole('alert')).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

describe('component stat units (as the extractor writes them)', () => {
  it('shows times as game seconds, power as plain counts, and sensor sensitivity', async () => {
    const { rowStats, detailStats } = await import('./componentStats')
    expect(rowStats({ port_type: 'quantum_drive', spool_time: 9.3 })).toEqual([{ label: 'Spool', value: '9.3 s' }])
    expect(rowStats({ port_type: 'power', power_output: 23 })).toEqual([{ label: 'Output', value: '23' }])
    const shield = detailStats({ port_type: 'shield', regen_delay: 4.5, power_draw: 5 })
    expect(shield).toContainEqual({ label: 'Regen delay', value: '4.5 s' })
    const sensor = detailStats({ port_type: 'sensor', radar_range: 0.95, power_draw: 6 })
    expect(sensor).toEqual([{ label: 'Sensitivity', value: '0.95' }, { label: 'Power draw', value: '6' }])
  })

  it('keeps small figures readable instead of rounding them to 0', async () => {
    const { detailStats } = await import('./componentStats')
    expect(detailStats({ port_type: 'quantum_drive', fuel_rate: 0.03864 })).toContainEqual({ label: 'Fuel rate', value: '0.03864' })
  })

  it('names the port in words, not by its key', async () => {
    const { portFacts } = await import('./componentStats')
    expect(portFacts({ port_name: 'hardpoint_power_plant_01', size_min: 3, size_max: 3 })[0]).toEqual({ label: 'Port', value: 'Power plant 01' })
  })

  it('leaves out the quantum disconnect range, whose unit is unknown', async () => {
    const { detailStats } = await import('./componentStats')
    expect(detailStats({ port_type: 'quantum_drive', quantum_range: 69893 }).map((s) => s.label)).not.toContain('Range')
  })
})

describe('style guard', () => {
  it('lists the rebuilt tab files and drops the legacy file', () => {
    const listed = JSON.parse(readFileSync(resolve(process.cwd(), 'src/ui/rebuilt-files.json'), 'utf8'))
    for (const f of [
      'src/pages/ShipDetail/LoadoutTabs.jsx', 'src/pages/ShipDetail/componentStats.js',
      'src/pages/ShipDetail/PaintsTab.jsx', 'src/pages/ShipDetail/SalvageTab.jsx',
      'src/pages/Loadout/ModulesSection.jsx',
    ]) expect(listed).toContain(f)
    expect(existsSync(resolve(process.cwd(), 'src/pages/ShipDetail/legacyTabs.jsx'))).toBe(false)
  })
})
