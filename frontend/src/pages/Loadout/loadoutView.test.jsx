import React from 'react'
import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import Loadout from './index'
import { groupSlots, loadoutTotals, totalsSections } from './slotGroups'

// UX overhaul plan 17a: the loadout view (page frame, totals and slots).

const state = vi.hoisted(() => ({ components: null, loading: false, error: null, refetch: null }))

const empty = { data: null, loading: false, error: null, refetch: () => {} }

vi.mock('../../hooks/useAPI', () => ({
  useShip: () => ({ ...empty, data: { id: 1, slug: 'test-ship', name: 'Test Ship', manufacturer_name: 'Anvil Aerospace', focus: 'Fighter', speed_scm: 220, speed_max: 1200, hull_hp: 5000 } }),
  useLoadoutComponents: () => ({ data: state.components, loading: state.loading, error: state.error, refetch: state.refetch }),
  useShipModules: () => empty,
  useOwnedModules: () => empty,
  useFleetLoadout: () => empty,
  useLoanerLoadout: () => empty,
  useModuleSelections: () => empty,
  useGadgetSelections: () => empty,
  useFleet: () => ({ ...empty, data: [] }),
  useLoadoutCart: () => empty,
  useStatus: () => ({ data: { features: {} } }),
  useRsiAccounts: () => empty,
  saveFleetLoadout: vi.fn(),
  resetFleetLoadout: vi.fn(),
  addToLoadoutCart: vi.fn(),
  saveLoanerLoadout: vi.fn(),
  resetLoanerLoadout: vi.fn(),
  saveModuleSelections: vi.fn(),
  resetModuleSelection: vi.fn(),
  saveGadgetSelections: vi.fn(),
  resetGadgetSelection: vi.fn(),
}))

vi.mock('../../hooks/useRenderVariants', () => ({
  useRenderVariants: () => ({ variants: [], loading: false, error: null }),
}))

// Plan 17b and plan 18 parts: stand-ins so this file tests the view only.
vi.mock('./PowerPips', () => ({ default: () => null }))
vi.mock('./LocationPlanner', () => ({ default: () => null }))
vi.mock('./ComponentPicker', () => ({
  default: ({ onSelect, onClose }) => (
    <div role="dialog" aria-label="Picker">
      <button type="button" onClick={() => onSelect({
        id: 99, uuid: 'new-gun', name: 'Attrition-3 Repeater', size: 3, grade: 'A', type: 'WeaponGun',
        manufacturer_name: 'Hurston Dynamics', dps: 600, damage_per_shot: 60, damage_energy: 60, rounds_per_minute: 600,
      })}>Pick Attrition</button>
      <button type="button" onClick={onClose}>Close picker</button>
    </div>
  ),
}))

const COMPONENTS = [
  { port_id: 1, port_name: 'hardpoint_weapon_left', port_type: 'weapon', category_label: 'Weapons', size_max: 3, component_size: 3, component_name: 'CF-337 Panther', child_name: 'CF-337 Panther', component_uuid: 'panther', manufacturer_name: 'Klaus & Werner', grade: 'A', dps: 400, damage_per_shot: 40, damage_energy: 40, rounds_per_minute: 600, editable: 1 },
  { port_id: 2, port_name: 'hardpoint_weapon_right', port_type: 'weapon', category_label: 'Weapons', size_max: 3, component_size: 3, mount_name: 'VariPuck S3 Gimbal Mount', component_name: 'CF-227 Badger', child_name: 'CF-227 Badger', sub_type: 'GunTurret', manufacturer_name: 'Klaus & Werner', dps: 300, damage_per_shot: 30, damage_energy: 30, rounds_per_minute: 600, editable: 1 },
  { port_id: 3, port_name: 'hardpoint_turret_top', port_type: 'turret', category_label: 'Turrets', size_max: 4, mount_name: 'Manned Turret', component_name: 'Manned Turret', weapon_count: 1, editable: 1 },
  { port_id: 4, port_name: 'turret_gun', parent_port_id: 3, port_type: 'weapon', size_max: 4, component_size: 4, component_name: 'M6A Cannon', child_name: 'M6A Cannon', dps: 200, damage_per_shot: 100, damage_physical: 100, rounds_per_minute: 120, editable: 1 },
  { port_id: 5, port_name: 'hardpoint_missile_rack', port_type: 'missile', mount_type: 'MissileLauncher', size_max: 4, component_size: 2, mount_name: 'MSD-442 Missile Rack', child_name: 'Ignite II', missile_count: 2, damage_per_shot: 1500, editable: 1 },
  { port_id: 6, port_name: 'hardpoint_shield', port_type: 'shield', category_label: 'Shields', size_max: 2, component_size: 2, component_name: 'FR-66', component_uuid: 'fr66', manufacturer_name: 'Gorgon Defender', grade: 'A', shield_hp: 12000, shield_regen: 400, resist_physical: 0.1, editable: 1 },
  { port_id: 7, port_name: 'hardpoint_power_plant', port_type: 'power', category_label: 'Power Plants', size_max: 2, component_size: 2, component_name: 'JS-500', power_output: 23, editable: 0 },
  { port_id: 8, port_name: 'hardpoint_quantum_drive', port_type: 'quantum_drive', category_label: 'Quantum Drives', size_max: 2, component_size: 2, component_name: 'Kama', quantum_speed: 532468700, quantum_range: 999, spool_time: 9.3, fuel_rate: 0.03864, editable: 1 },
  { port_id: 9, port_name: 'hardpoint_jump_drive', parent_port_id: 8, port_type: 'jump_drive', size_max: 2, component_size: 2, component_name: 'Jump Drive XL', editable: 1 },
  { port_id: 10, port_name: 'hardpoint_cooler', port_type: 'cooler', category_label: 'Coolers', size_max: 2, component_name: null, editable: 1 },
  { port_id: 11, port_name: 'ammo_slot', port_type: 'weapon', size_max: 1, component_name: 'Ammo' },
]

const renderPage = (search = '') =>
  render(
    <MemoryRouter initialEntries={[`/loadout/test-ship${search}`]}>
      <Routes>
        <Route path="/loadout/:slug" element={<Loadout />} />
      </Routes>
    </MemoryRouter>,
  )

beforeEach(() => {
  state.components = COMPONENTS
  state.loading = false
  state.error = null
  state.refetch = vi.fn()
})

describe('groupSlots', () => {
  it('groups slots by type in a fixed order, hangs turret weapons on the turret and drops noise ports', () => {
    const groups = groupSlots(COMPONENTS)
    expect(groups.map((g) => g.label)).toEqual(['Weapons', 'Turrets', 'Missiles', 'Shields', 'Power Plants', 'Coolers', 'Quantum Drives'])
    expect(groups.find((g) => g.label === 'Turrets').items.map((i) => i.port_id)).toEqual([3, 4])
    expect(groups.flatMap((g) => g.items).some((i) => i.port_name === 'ammo_slot')).toBe(false)
  })

  it("drops a turret's radar screen, which the data lists as a weapon port", () => {
    const groups = groupSlots([...COMPONENTS, { port_id: 12, port_name: 'screen_radar', parent_port_id: 3, port_type: 'weapon', size_max: 1, component_name: null }])
    expect(groups.flatMap((g) => g.items).some((i) => i.port_name === 'screen_radar')).toBe(false)
  })
})

describe('loadout totals', () => {
  it('adds up the fitted parts', () => {
    const t = loadoutTotals(COMPONENTS)
    expect(t.dps).toBe(900)
    expect(t.alpha).toBe(170)
    expect(t.shieldHp).toBe(12000)
    expect(t.power).toBe(23)
  })

  it('formats quantum speed from cm/s and spool time in seconds, and leaves out quantum range', () => {
    const t = loadoutTotals(COMPONENTS)
    const quantum = totalsSections(t, t).find((s) => s.title === 'Quantum')
    const facts = Object.fromEntries(quantum.rows.map((r) => [r.label, r.value]))
    expect(facts.Speed).toBe('5.32 Mm/s')
    expect(facts['Spool time']).toBe('9.3 s')
    expect(facts['Fuel rate']).toBe('0.03864')
    expect(quantum.rows.some((r) => /range/i.test(r.label))).toBe(false)
  })

  it('says what a total was when a part changes it, and nothing when it does not', () => {
    const stock = loadoutTotals(COMPONENTS)
    const now = loadoutTotals(COMPONENTS.map((c) => (c.port_id === 1 ? { ...c, dps: 600 } : c)))
    const fire = totalsSections(stock, now).find((s) => s.title === 'Firepower')
    const dps = fire.rows.find((r) => r.label === 'DPS')
    expect(dps.value).toBe('1,100')
    expect(dps.was).toBe('900')
    expect(fire.rows.find((r) => r.label === 'Alpha').was).toBeUndefined()
  })

  it('leaves out totals that are zero', () => {
    const t = loadoutTotals(COMPONENTS)
    const titles = totalsSections(t, t).map((s) => s.title)
    expect(titles).not.toContain('Cooling')
  })
})

describe('Loadout view', () => {
  it('shows the ship, where the page sits and a link to the ship detail page', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Test Ship' })).toBeInTheDocument()
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Ships' })).toHaveAttribute('href', '/ships')
    expect(within(crumbs).getByText('Loadout')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Ship details' })).toHaveAttribute('href', '/ships/test-ship')
  })

  it('shows every slot with what is fitted, grouped by slot type', () => {
    renderPage()
    const weapons = screen.getByRole('region', { name: 'Weapons' })
    expect(within(weapons).getByText('CF-337 Panther')).toBeInTheDocument()
    expect(within(weapons).getByText('CF-227 Badger')).toBeInTheDocument()
    expect(within(weapons).getByText('On VariPuck S3 Gimbal Mount')).toBeInTheDocument()
    const turrets = screen.getByRole('region', { name: 'Turrets' })
    expect(within(turrets).getByText('M6A Cannon')).toBeInTheDocument()
    const missiles = screen.getByRole('region', { name: 'Missiles' })
    expect(within(missiles).getByText('MSD-442 Missile Rack')).toBeInTheDocument()
    expect(within(missiles).getByText('2 × Ignite II, size 2')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Shields' })).getByText('FR-66')).toBeInTheDocument()
    const power = screen.getByRole('region', { name: 'Power Plants' })
    expect(within(power).getByText('JS-500')).toBeInTheDocument()
    expect(within(power).getByText('Locked')).toBeInTheDocument()
    const quantum = screen.getByRole('region', { name: 'Quantum Drives' })
    expect(within(quantum).getByText('Kama')).toBeInTheDocument()
    expect(within(quantum).getByText('Jump Drive XL')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Coolers' })).getByText('Empty')).toBeInTheDocument()
  })

  it('says how many missiles a rack holds when the data does not name them', () => {
    state.components = [{ port_id: 20, port_name: 'hardpoint_missilerack_left', port_type: 'missile', mount_type: 'MissileLauncher', size_max: 3, component_size: 3, mount_name: 'MSD-322 Missile Rack', component_name: 'MSD-322 Missile Rack', child_name: 'MSD-322 Missile Rack', missile_count: 2, editable: 1 }]
    renderPage()
    const missiles = screen.getByRole('region', { name: 'Missiles' })
    expect(within(missiles).getByText('Holds 2 missiles')).toBeInTheDocument()
    expect(within(missiles).queryByText(/No missiles/)).toBeNull()
  })

  it('shows the totals, with units the extractor writes', () => {
    renderPage()
    const totals = screen.getByRole('region', { name: 'Totals' })
    expect(within(totals).getByText('900')).toBeInTheDocument()
    expect(within(totals).getByText('5.32 Mm/s')).toBeInTheDocument()
    expect(within(totals).getByText('9.3 s')).toBeInTheDocument()
  })

  it('updates the totals when a fitted part changes, and says what changed', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Change CF-337 Panther/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Pick Attrition' }))
    const totals = screen.getByRole('region', { name: 'Totals' })
    expect(within(totals).getAllByText('1,100').length).toBeGreaterThan(0)
    expect(within(totals).getAllByText('was 900').length).toBeGreaterThan(0)
    expect(screen.getByText('1 part changed')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Weapons' })).getByText('Attrition-3 Repeater')).toBeInTheDocument()
  })

  it('puts a changed weapon back with its reset button', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Change CF-337 Panther/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Pick Attrition' }))
    fireEvent.click(screen.getByRole('button', { name: 'Put back CF-337 Panther' }))
    expect(within(screen.getByRole('region', { name: 'Weapons' })).getByText('CF-337 Panther')).toBeInTheDocument()
    expect(screen.queryByText('1 part changed')).toBeNull()
  })

  it('offers no cart button on an empty weapon slot', () => {
    state.components = [{ port_id: 30, port_name: 'hardpoint_weapon_nose', port_type: 'weapon', category_label: 'Weapons', size_max: 2, component_name: null, child_name: null, editable: 1 }]
    renderPage()
    const weapons = screen.getByRole('region', { name: 'Weapons' })
    expect(within(weapons).getByRole('button', { name: 'Change Empty' })).toBeInTheDocument()
    expect(within(weapons).queryByRole('button', { name: /to cart/ })).toBeNull()
  })

  it('hides and shows a group', () => {
    renderPage()
    const shields = screen.getByRole('region', { name: 'Shields' })
    const toggle = within(shields).getByRole('button', { name: 'Hide' })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(toggle)
    expect(within(shields).queryByText('FR-66')).toBeNull()
    expect(within(shields).getByRole('button', { name: 'Show' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('never prints undefined or NaN', () => {
    const { container } = renderPage()
    expect(container.textContent).not.toMatch(/undefined|NaN/)
  })

  it('shows a loading state while the loadout loads', () => {
    state.components = null
    state.loading = true
    renderPage()
    expect(screen.getByRole('status')).toBeInTheDocument()
  })

  it('shows an error with a retry when the loadout fails', () => {
    state.components = null
    state.error = 'HTTP 500'
    renderPage()
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.queryByText(/HTTP 500/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(state.refetch).toHaveBeenCalled()
  })

  it('says so when the ship has no loadout data', () => {
    state.components = []
    renderPage()
    expect(screen.getByRole('heading', { name: 'No loadout data yet' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Test Ship' })).toBeInTheDocument()
  })
})

describe('plan 17a files', () => {
  const root = path.resolve(__dirname, '../../..')
  const listed = JSON.parse(fs.readFileSync(path.join(root, 'src/ui/rebuilt-files.json'), 'utf8'))

  it('lists the rebuilt loadout view files for the style guard', () => {
    for (const f of ['index.jsx', 'slotGroups.js', 'SlotGroup.jsx', 'LoadoutTotals.jsx', 'WeaponBlock.jsx', 'MissileBlock.jsx', 'TurretHeader.jsx', 'LockedPort.jsx']) {
      expect(listed).toContain(`src/pages/Loadout/${f}`)
    }
  })

  it('removes the old totals panels', () => {
    expect(fs.existsSync(path.join(root, 'src/pages/Loadout/StatsPanel.jsx'))).toBe(false)
    expect(fs.existsSync(path.join(root, 'src/pages/Loadout/DamageBreakdown.jsx'))).toBe(false)
  })
})
