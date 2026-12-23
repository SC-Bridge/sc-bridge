// The rock calculator on the Showroom kit (UX overhaul plan 37). The golden
// numbers are unchanged from before the rebuild; how a test picks a laser or a
// rock (kit selects) and the verdict's wording ("Can crack", in words rather
// than in red or green) are new.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import RockCalculator, { clampMassToScope, formatDuration } from './RockCalculator'
import { LOCAL_KEY } from './loadoutStore'

const session = { data: null }
vi.mock('../../lib/auth-client', () => ({
  useSession: () => session,
}))

const prefs = { data: null }
const setPreferences = vi.fn(() => Promise.resolve({ ok: true }))
vi.mock('../../hooks/useAPI', () => ({
  usePreferences: () => prefs,
  setPreferences: (...args) => setPreferences(...args),
}))

// Ship-scope golden fixture — power_capacity_per_mass=10, decay_per_mass=0.2
// mirrors the golden values in computeCrackFeasibility.test.js so the
// expected canCrack/timeToCrack/marginPct numbers below are cross-checked
// against that module's own test suite, not just this integration test.
const LASER = { id: 1, size: 1, name: 'Test Laser', beam_dps: 2000, module_slots: 0 }
// A laser with one module slot + the Rieger MK3's real 4.9 damage multiplier
// (1.25) — the Rieger series exists specifically to raise laser power.
const LASER_MODULAR = { id: 2, size: 1, name: 'Modular Laser', beam_dps: 2000, module_slots: 1 }
const MODULE_RIEGER = { id: 10, name: 'Rieger MK3', type: 'passive', damage_multiplier: 1.25 }
const MODULE_SURGE = { id: 11, name: 'Surge', type: 'active', damage_multiplier: 1.5, charges: 5, lifetime: 15 }
// Klein S1's real 4.9 resistanceModifier (-45%) — the sought-after upgrade.
const LASER_KLEIN = { id: 3, size: 1, name: 'Klein S1', beam_dps: 2000, module_slots: 0, mod_resistance: -0.45 }
const COMPOSITION = {
  uuid: 'comp-1',
  name: 'Asteroid_CType_Iron',
  class_name: 'Asteroid_CType_Iron',
  rock_type: 'asteroid_ship',
  composition_json: '[]',
  deposit_name: 'Test Deposit',
}
const ROCK_ENTITY = {
  composition_uuid: 'comp-1',
  rock_category: 'ship_asteroid',
  laser_damage_full_value: 500,
}
const SHIP_GLOBAL_PARAMS = { scope: 'ship', power_capacity_per_mass: 10, decay_per_mass: 0.2, optimal_window_size: 0.1 }

// Helix S1's real 4.9 resistanceModifier (-30%).
const LASER_HELIX = { id: 4, size: 1, name: 'Helix S1', beam_dps: 2000, module_slots: 0, mod_resistance: -0.3 }

// The generic C-Type asteroid (`asteroid_ctype`) worked example from
// tools/docs/superpowers/specs/
// 2026-07-30-mining-resistance-composition-findings.md §6 — rockResistance
// 0.2408 renormalised, which is what makes an 8000-mass rock genuinely
// marginal for a single S1 laser.
const C_TYPE_PARTS = [
  { element: 'aluminium', min_pct: 50, max_pct: 50, probability: 0.85 },
  { element: 'hephaestanite', min_pct: 45, max_pct: 45, probability: 0.6 },
  { element: 'taranite', min_pct: 35, max_pct: 35, probability: 0.3 },
  { element: 'bexalite', min_pct: 35, max_pct: 35, probability: 0.3 },
  { element: 'gold', min_pct: 35, max_pct: 35, probability: 0.07 },
  { element: 'quantainium', min_pct: 35, max_pct: 35, probability: 0.05 },
]
const C_TYPE_ELEMENT_ROWS = [
  { class_name: 'aluminium', resistance: -0.4, instability: 0 },
  { class_name: 'hephaestanite', resistance: -0.3, instability: 0 },
  { class_name: 'taranite', resistance: 0.5, instability: 0 },
  { class_name: 'bexalite', resistance: 0.6, instability: 0 },
  { class_name: 'gold', resistance: 0.5, instability: 0 },
  { class_name: 'quantainium', resistance: 0.95, instability: 0 },
]
const C_TYPE_COMPOSITION = { ...COMPOSITION, composition_json: JSON.stringify(C_TYPE_PARTS) }

function baseData(overrides = {}) {
  return {
    lasers: [LASER],
    modules: [],
    gadgets: [],
    compositions: [COMPOSITION],
    elements: [],
    rock_entities: [ROCK_ENTITY],
    global_params: [SHIP_GLOBAL_PARAMS],
    ...overrides,
  }
}

function cTypeData(overrides = {}) {
  return baseData({ compositions: [C_TYPE_COMPOSITION], elements: C_TYPE_ELEMENT_ROWS, ...overrides })
}

function renderCalculator(data) {
  return render(
    <MemoryRouter>
      <RockCalculator data={data} />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  session.data = null
  prefs.data = null
  setPreferences.mockClear()
  localStorage.clear()
})

// Choose the option whose text matches, in a kit select.
function choose(select, text) {
  const option = [...select.querySelectorAll('option')].find((o) => (text instanceof RegExp ? text.test(o.textContent) : o.textContent === text))
  if (!option) throw new Error(`no option ${text}`)
  fireEvent.change(select, { target: { value: option.value } })
}

const slot = (name = 'S1 Laser') => screen.getByRole('group', { name })

function selectLaser(optionText = /Test Laser \(S1\)/) {
  choose(within(slot()).getByRole('combobox', { name: 'Laser' }), optionText)
}

function selectRock() {
  choose(screen.getByRole('combobox', { name: 'Rock' }), 'Test Deposit')
}

function selectModule(moduleLabel, optionText) {
  choose(within(slot()).getByRole('combobox', { name: moduleLabel }), optionText)
}

function selectLaserAndRock() {
  selectLaser()
  selectRock()
}

function massBox() {
  return screen.getByRole('textbox', { name: 'Exact number' })
}

function setMass(value) {
  const box = massBox()
  box.focus()
  fireEvent.change(box, { target: { value } })
  fireEvent.keyDown(box, { key: 'Enter' })
}

// The verdict section's key numbers, as { label: value }.
function verdictNumbers() {
  const section = screen.getByRole('region', { name: 'Can it crack?' })
  const out = {}
  for (const pair of section.querySelectorAll('dl > div')) {
    out[pair.querySelector('dt').textContent] = pair.querySelector('dd').textContent
  }
  return out
}

describe('RockCalculator — rock mass crack feasibility', () => {
  it('asks for a laser and a rock before showing any result', () => {
    renderCalculator(baseData())
    expect(screen.queryByRole('slider', { name: 'Rock mass' })).toBeNull()
    expect(screen.getByText('Choose a laser and the rock you scanned to see whether it cracks.')).toBeTruthy()
  })

  it('keeps the slider visible but hides the verdict when the scope has no global params loaded', () => {
    renderCalculator(baseData({ global_params: [] }))
    selectLaserAndRock()
    // computeCrackFeasibility({ globalParams: null }) returns null: the verdict
    // is inert, but the slider stays, the only control that could recover it.
    expect(screen.getByRole('slider', { name: 'Rock mass' })).toBeTruthy()
    expect(screen.queryByText('Can crack')).toBeNull()
    expect(screen.queryByText("Can't crack")).toBeNull()
  })

  it('defaults to the ship scope mass (8000) and cracks per the golden math', () => {
    renderCalculator(baseData())
    selectLaserAndRock()

    expect(massBox()).toHaveValue('8000')
    expect(screen.getByText('Can crack')).toBeTruthy()
    // mass 8000, effectiveDPS 2000 -> capacity 80000, decay 1600, netRate 400,
    // timeToCrack 200s ("3m 20s"), marginPct 25 (matches computeCrackFeasibility.test.js)
    expect(verdictNumbers()).toEqual({ 'Best case': '3m 20s', 'Power margin': '+25%' })
  })

  it("flips to Can't crack and drops the best case once mass pushes decay past effective DPS", () => {
    renderCalculator(baseData())
    selectLaserAndRock()
    setMass('20000')

    // mass 20000 -> decay 4000 > effectiveDPS 2000 -> canCrack=false
    expect(screen.getByText("Can't crack")).toBeTruthy()
    // netRate -2000, marginPct -50, signed with a true minus
    expect(verdictNumbers()).toEqual({ 'Power margin': '−50%' })
  })

  it('mass=0 is a recoverable dead zone, not a self-inflicted trap', () => {
    renderCalculator(baseData())
    selectLaserAndRock()
    setMass('0')

    expect(screen.queryByText('Can crack')).toBeNull()
    expect(screen.queryByText("Can't crack")).toBeNull()
    expect(screen.getByRole('slider', { name: 'Rock mass' })).toBeTruthy()
    expect(massBox()).toHaveValue('0')

    setMass('8000')
    expect(screen.getByText('Can crack')).toBeTruthy()
  })

  it('moves the mass by keyboard on the slider', () => {
    renderCalculator(baseData())
    selectLaserAndRock()
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Rock mass' }), { key: 'PageUp' })
    expect(massBox()).toHaveValue('9000')
  })
})

// Total DPS is Σ_lasers (beam_dps × Π_modules damage_multiplier) — see the
// resistance-composition findings doc §7.2.
describe('RockCalculator — module damage multipliers in total DPS', () => {
  it('multiplies laser DPS by an installed module damage multiplier', () => {
    renderCalculator(baseData({ lasers: [LASER_MODULAR], modules: [MODULE_RIEGER] }))
    selectLaser(/Modular Laser \(S1\)/)
    selectModule('Module 1', 'Rieger MK3')
    selectRock()

    // 2000 × 1.25 = 2500 effective DPS; mass 8000 → decay 1600, netRate 900,
    // capacity 80000 → 88.9s, margin 900/1600 = 56.25%.
    expect(verdictNumbers()).toEqual({ 'Best case': '1m 29s', 'Power margin': '+56%' })
  })

  it('leaves DPS untouched when no module is installed', () => {
    renderCalculator(baseData({ lasers: [LASER_MODULAR], modules: [MODULE_RIEGER] }))
    selectLaser(/Modular Laser \(S1\)/)
    selectRock()
    expect(verdictNumbers()).toEqual({ 'Best case': '3m 20s', 'Power margin': '+25%' })
  })

  it('groups the module choices into active and passive', () => {
    renderCalculator(baseData({ lasers: [LASER_MODULAR], modules: [MODULE_RIEGER, MODULE_SURGE] }))
    selectLaser(/Modular Laser \(S1\)/)
    const groups = within(within(slot()).getByRole('combobox', { name: 'Module 1' })).getAllByRole('group')
    expect(groups.map((g) => g.getAttribute('label'))).toEqual(['Active', 'Passive'])
    expect(within(groups[0]).getByRole('option').textContent).toBe('Surge, 5 uses, 15 s')
  })
})

// The crack verdict is fed resistance-adjusted DPS:
//   effectiveDPS = totalDps × (1 - clamp(rockResistance × (1 + Σmod), 0, 0.95))
// Goldens below are the findings doc §6 table for asteroid_ctype at 2000 base
// DPS / 8000 mass / ship scope (capacity 80000, decay 1600).
describe('RockCalculator — resistance-adjusted crack verdict', () => {
  it("a bare 2000 DPS laser can't crack an 8000-mass C-Type asteroid", () => {
    renderCalculator(cTypeData())
    selectLaserAndRock()

    // damageFactor 0.7592 → 1518.3 effective DPS vs 1600 decay → net -81.7.
    expect(screen.getByText("Can't crack")).toBeTruthy()
    expect(verdictNumbers()).toEqual({ 'Power margin': '−5%' })
  })

  it('Helix S1 (-30% resistance) turns the same rock into a slow crack', () => {
    renderCalculator(cTypeData({ lasers: [LASER_HELIX] }))
    selectLaser(/Helix S1 \(S1\)/)
    selectRock()

    // effectiveResistance 0.1686 → 1662.8 DPS → net 62.8 → 80000/62.8 = 1273.6s
    expect(screen.getByText('Can crack')).toBeTruthy()
    expect(verdictNumbers()).toEqual({ 'Best case': '21m 14s', 'Power margin': '+4%' })
  })

  it('Klein S1 (-45% resistance) cracks it in half the time', () => {
    renderCalculator(cTypeData({ lasers: [LASER_KLEIN] }))
    selectLaser(/Klein S1 \(S1\)/)
    selectRock()

    // effectiveResistance 0.1325 → 1735.1 DPS → net 135.1 → 592.3s
    expect(verdictNumbers()).toEqual({ 'Best case': '9m 52s', 'Power margin': '+8%' })
  })

  it('keeps the multi-variant caveat', () => {
    const variant = { ...C_TYPE_COMPOSITION, uuid: 'comp-2', class_name: 'Asteroid_CType_Tin', name: 'Asteroid_CType_Tin' }
    renderCalculator(cTypeData({
      compositions: [C_TYPE_COMPOSITION, variant],
      rock_entities: [ROCK_ENTITY, { ...ROCK_ENTITY, composition_uuid: 'comp-2' }],
    }))
    selectLaserAndRock()

    expect(screen.getByText(/average of its 2 variants/)).toBeTruthy()
  })

  it('labels mass with no unit — the scan HUD number is unitless', () => {
    renderCalculator(cTypeData())
    selectLaserAndRock()
    expect(screen.queryByText(/kg/)).toBeNull()
    expect(screen.getByRole('slider', { name: 'Rock mass' })).toBeTruthy()
  })

  it('says a dead-even power margin is not enough', () => {
    renderCalculator(baseData()) // no elements → rockResistance 0 → 2000 DPS
    selectLaserAndRock()
    setMass('10000')

    // decay 2000 == DPS 2000 → netRate 0 → the pool never fills.
    expect(screen.getByText("Can't crack")).toBeTruthy()
    expect(verdictNumbers()).toEqual({ 'Power margin': '0%' })
  })

  it("lists the chosen variant's elements with their difficulty in words", () => {
    renderCalculator(cTypeData())
    selectLaserAndRock()
    choose(screen.getByRole('combobox', { name: /dominant element/i }), 'Iron')
    const table = screen.getByRole('table', { name: "What's in the rock" })
    const quantainium = within(table).getByRole('row', { name: /Quantainium/ })
    expect(within(quantainium).getByText('Brutal')).toBeTruthy()
    expect(within(quantainium).getByText('+95%')).toBeTruthy()
  })
})

describe('RockCalculator — a rock with no figures', () => {
  it('says the data has none rather than asking for a rock again', () => {
    renderCalculator(baseData({ rock_entities: [] }))
    selectLaserAndRock()
    expect(screen.queryByText('Choose a laser and the rock you scanned to see whether it cracks.')).toBeNull()
    expect(screen.getByText('The game data has no figures for this rock, so the calculator can’t work it out. Try another variant.')).toBeTruthy()
  })
})

// The charge window is hidden until its maths is checked against the game
// files (Gavin's call in plan 37): on staging data it put 62 of 261 rock
// variants past 100%, and the old page's "past 90% is a catastrophic
// shatter" line came from no game data.
describe('RockCalculator — no charge window', () => {
  it('makes no claim about when to release', () => {
    renderCalculator(baseData())
    selectLaserAndRock()
    expect(screen.getByText('Can crack')).toBeTruthy()
    expect(screen.queryByText('When to release')).toBeNull()
    expect(screen.queryByText(/Past 90%/)).toBeNull()
    expect(screen.queryByText(/Hold the charge/)).toBeNull()
  })
})

describe('formatDuration', () => {
  it('keeps short times as they were', () => {
    expect(formatDuration(4.25)).toBe('4.3s')
    expect(formatDuration(42)).toBe('42s')
    expect(formatDuration(200)).toBe('3m 20s')
    expect(formatDuration(600)).toBe('10m')
  })

  it('says hours past an hour', () => {
    expect(formatDuration(3600)).toBe('1h')
    expect(formatDuration(231958)).toBe('64h 26m')
  })
})

describe('RockCalculator — a margin under one percent', () => {
  it('is not rounded to 0% beside a crack', () => {
    renderCalculator(baseData())
    selectLaserAndRock()
    setMass('9950') // decay 1990 vs 2000 DPS → net 10, margin +0.5%
    expect(screen.getByText('Can crack')).toBeTruthy()
    expect(verdictNumbers()['Power margin']).toBe('+0.5%')
  })

  it('says under 0.1% rather than 0% when the margin is thinner still', () => {
    renderCalculator(baseData())
    selectLaserAndRock()
    setMass('9999') // decay 1999.8 vs 2000 → margin +0.01%
    expect(verdictNumbers()['Power margin']).toBe('Under +0.1%')
  })
})

// Mass is scope-scaled (ship 0–40000, fps 0–10, ground_vehicle 0–2000), so a
// scope swap must not strand a ship-sized mass in an fps-sized range.
describe('clampMassToScope', () => {
  it('keeps a mass the new scope can represent', () => {
    expect(clampMassToScope(5, { min: 0, max: 10, default: 1 })).toBe(5)
  })

  it('falls back to the new scope default when the mass is out of range', () => {
    expect(clampMassToScope(8000, { min: 0, max: 10, default: 1 })).toBe(1)
    expect(clampMassToScope(-5, { min: 0, max: 10, default: 1 })).toBe(1)
  })

  it('falls back when the mass is not a number', () => {
    expect(clampMassToScope(undefined, { min: 0, max: 40000, default: 8000 })).toBe(8000)
  })
})

// mod_resistance is a CIG FloatModifierMultiplicative: negative = the rock
// fights back less = better laser (findings §7.1).
describe('RockCalculator — resistance modifier direction', () => {
  it('says a resistance-reducing laser (Klein -45%) helps', () => {
    renderCalculator(baseData({ lasers: [LASER_KLEIN] }))
    selectLaser(/Klein S1 \(S1\)/)
    selectRock()
    const bonuses = screen.getByText('Your laser and module bonuses').closest('details')
    bonuses.open = true
    fireEvent(bonuses, new Event('toggle'))
    const row = within(bonuses).getByText('Resistance').closest('li')
    expect(within(row).getByText('Helps: the rock resists less')).toBeTruthy()
    expect(within(row).getByText('−45%')).toBeTruthy()
  })
})

describe('RockCalculator — saved loadouts', () => {
  it('saves to this browser when signed out and reloads it', () => {
    renderCalculator(baseData())
    selectLaser()
    fireEvent.change(screen.getByRole('textbox', { name: 'Loadout name' }), { target: { value: 'Rock run' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save loadout' }))
    expect(screen.getByText('Saved in this browser')).toBeTruthy()
    expect(JSON.parse(localStorage.getItem(LOCAL_KEY))[0].name).toBe('Rock run')

    choose(within(slot()).getByRole('combobox', { name: 'Laser' }), 'None')
    fireEvent.click(screen.getByRole('button', { name: /^Rock run/ }))
    expect(within(slot()).getByRole('combobox', { name: 'Laser' }).value).toBe('1')
  })

  it('saves to the account when signed in', () => {
    session.data = { user: { id: 'u1' } }
    prefs.data = { miningLoadouts: null }
    renderCalculator(baseData())
    selectLaser()
    fireEvent.change(screen.getByRole('textbox', { name: 'Loadout name' }), { target: { value: 'Account run' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save loadout' }))
    expect(setPreferences).toHaveBeenCalledTimes(1)
    expect(JSON.parse(setPreferences.mock.calls[0][0].miningLoadouts)[0].name).toBe('Account run')
    expect(screen.getByText('Saved to your account')).toBeTruthy()
  })

  it('asks before deleting a saved loadout', () => {
    renderCalculator(baseData())
    selectLaser()
    fireEvent.change(screen.getByRole('textbox', { name: 'Loadout name' }), { target: { value: 'Rock run' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save loadout' }))

    fireEvent.click(screen.getByRole('button', { name: 'Delete Rock run' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete Rock run?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep it' }))
    expect(screen.getByRole('button', { name: /^Rock run/ })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Delete Rock run' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete loadout' }))
    expect(screen.queryByRole('button', { name: /^Rock run/ })).toBeNull()
  })

  it('needs a name and a laser to save', () => {
    renderCalculator(baseData())
    const save = screen.getByRole('button', { name: 'Save loadout' })
    expect(save.disabled).toBe(true)
    fireEvent.change(screen.getByRole('textbox', { name: 'Loadout name' }), { target: { value: 'Empty' } })
    expect(save.disabled).toBe(true)
    selectLaser()
    expect(save.disabled).toBe(false)
  })
})
