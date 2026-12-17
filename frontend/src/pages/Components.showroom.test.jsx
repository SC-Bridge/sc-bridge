import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import Components from './Components'
import { keyColumns, sortComponents, applyFilters, filterOptions, FILTERS } from './Components/componentsConfig'

// Ship components as a Showroom page (UX overhaul plan 20): the eight types
// as tabs, one table of key numbers per type, every number on tap.

const R = (hash) => ({ hash, width: 2048, height: 1400, view: 'iso' })

const shield = (id, name, over = {}) => ({
  id, name, manufacturer_name: 'Gorgon Defender Industries', size: 2, grade: 1, class: 'Military',
  shield_hp: 1000, shield_regen: 50, regen_delay: 7.72, downed_regen_delay: 15.4,
  resist_physical: 0.25, resist_distortion: 0.95, power_draw: 6, hp: 500, mass: 3000, em_signature: 1200,
  render: R(`s${id}`), render_variants_kind: 'vehicle_component', render_item_key: `shld_${id}`,
  ...over,
})

const SHIELDS = [
  shield(1, 'FR-66', { shield_hp: 1056000, shield_regen: 77440 }),
  shield(2, 'Holdstrong', { manufacturer_name: 'Seal Corporation', size: 1, shield_hp: 90000, shield_regen: 9000, grade: 3 }),
  shield(3, 'Palisade', { manufacturer_name: 'Basilisk', size: 3, shield_hp: 2000000, shield_regen: 100000, regen_delay: null, render: null }),
  shield(4, 'Rampart', { manufacturer_name: 'Basilisk', size: 2, shield_hp: 500000, shield_regen: 40000 }),
  shield(5, 'Sukoran', { manufacturer_name: 'Banu', size: 2, shield_hp: 300000, shield_regen: 30000 }),
]

const QUANTUM = [{
  id: 20, name: 'Allegro', manufacturer_name: 'RAMP Corporation', size: 1, grade: 1,
  quantum_speed: 1262910000, spool_time: 9.9, cooldown_time: 29.3, fuel_rate: 0.0613, quantum_range: 73206, power_draw: 6,
}]

const { state } = vi.hoisted(() => ({ state: { byType: {}, calls: [] } }))

vi.mock('../hooks/useAPI', () => ({
  useComponents: (type) => {
    state.calls.push(type)
    return state.byType[type] ?? { data: null, loading: false, error: null, refetch: () => {} }
  },
}))

vi.mock('../hooks/useRenderVariants', () => ({
  useRenderVariants: () => ({
    variants: [{ variant: '', view: 'iso', hash: 'v0', width: 2048, height: 1400, name: null }],
    loading: false,
    error: null,
  }),
}))

const ok = (type, components) => ({ data: { type, components }, loading: false, error: null, refetch: vi.fn() })

function Where() {
  const l = useLocation()
  return <output data-testid="where">{l.pathname + l.search}</output>
}

function page(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/components/:type" element={<><Components /><Where /></>} />
      </Routes>
    </MemoryRouter>,
  )
}

const where = () => screen.getByTestId('where').textContent
const table = () => screen.getByRole('table', { name: 'Shields' })
const rowNames = () => within(table()).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[1].querySelector('button')?.textContent)

beforeEach(() => {
  state.calls = []
  state.byType = { shield: ok('shield', SHIELDS), quantum_drive: ok('quantum_drive', QUANTUM) }
  localStorage.clear()
})

describe('Components page', () => {
  it('shows the eight types as tabs, with the address type selected', () => {
    page('/components/shields')
    expect(screen.getByRole('heading', { level: 1, name: 'Ship components' })).toBeInTheDocument()
    const tabs = within(screen.getByRole('tablist', { name: 'Component type' })).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual([
      'Weapons', 'Shields', 'Coolers', 'Power plants', 'Quantum drives', 'Turrets', 'Missiles', 'Sensors',
    ])
    expect(screen.getByRole('tab', { name: 'Shields' })).toHaveAttribute('aria-selected', 'true')
    expect(state.calls).toContain('shield')
  })

  it('gives each type its own address', async () => {
    page('/components/shields?q=fr')
    await userEvent.click(screen.getByRole('tab', { name: 'Quantum drives' }))
    expect(where()).toBe('/components/quantum-drives')
    expect(screen.getByRole('tab', { name: 'Quantum drives' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('table', { name: 'Quantum drives' })).toBeInTheDocument()
  })

  it('sends an unknown type to weapons', () => {
    page('/components/warp-cores')
    expect(where()).toBe('/components/weapons')
  })

  it('lists components in one table of key numbers with units', () => {
    page('/components/shields')
    const headers = within(table()).getAllByRole('columnheader').map((h) => h.textContent.trim())
    expect(headers).toEqual(expect.arrayContaining(['Name', 'Shield HP', 'Regen', 'Regen delay', 'Physical']))
    const fr = within(table()).getByRole('button', { name: 'FR-66' }).closest('tr')
    expect(fr).toHaveTextContent('1,056,000')
    expect(fr).toHaveTextContent('77,440/s')
    expect(fr).toHaveTextContent('7.7 s')
    expect(fr).toHaveTextContent('25%')
    expect(fr).toHaveTextContent('Gorgon Defender Industries, Size 2, Grade 1')
    expect(screen.getByText('5 of 5 shields')).toBeInTheDocument()
  })

  it('shows quantum speed in km/s or Mm/s, never raw centimetres', () => {
    page('/components/quantum-drives')
    const row = screen.getByRole('button', { name: 'Allegro' }).closest('tr')
    expect(row).toHaveTextContent('12.63 Mm/s')
    expect(row).toHaveTextContent('9.9 s')
  })

  it('keeps the first two numbers on phones and the rest for wider screens', () => {
    page('/components/shields')
    const headers = within(table()).getAllByRole('columnheader')
    // Compare, Name, then the numbers.
    const numbers = headers.slice(2)
    expect(numbers[0].className).not.toMatch(/\bhidden\b/)
    expect(numbers[1].className).not.toMatch(/\bhidden\b/)
    for (const h of numbers.slice(2)) expect(h.className).toMatch(/\bhidden md:table-cell\b/)
    expect(headers[0].className).toMatch(/\bhidden md:table-cell\b/)
  })

  it('marks a missing number as none, never undefined or NaN', () => {
    page('/components/shields')
    const row = screen.getByRole('button', { name: 'Palisade' }).closest('tr')
    expect(within(row).getByText('none')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/undefined|NaN|null/)
  })

  it('sorts by the type’s main number first, highest first', () => {
    page('/components/shields')
    expect(rowNames()).toEqual(['Palisade', 'FR-66', 'Rampart', 'Sukoran', 'Holdstrong'])
    expect(within(table()).getByRole('columnheader', { name: /Shield HP/ })).toHaveAttribute('aria-sort', 'descending')
  })

  it('sorts by a column header and keeps it in the address', async () => {
    page('/components/shields')
    await userEvent.click(within(table()).getByRole('button', { name: 'Sort by Regen delay' }))
    expect(where()).toContain('sort=regen_delay')
    expect(where()).toContain('dir=desc')
    await userEvent.click(within(table()).getByRole('button', { name: 'Sort by Regen delay' }))
    expect(where()).toContain('dir=asc')
    expect(within(table()).getByRole('columnheader', { name: /Regen delay/ })).toHaveAttribute('aria-sort', 'ascending')
  })

  it('reads an existing sort from the address', () => {
    page('/components/shields?sort=shield_hp&dir=asc')
    expect(rowNames()).toEqual(['Holdstrong', 'Sukoran', 'Rampart', 'FR-66', 'Palisade'])
  })

  it('offers sorting from a Sort control, for phones', async () => {
    page('/components/shields')
    const sort = screen.getAllByLabelText('Sort by')[0]
    await userEvent.selectOptions(sort, 'name:asc')
    expect(rowNames()).toEqual(['FR-66', 'Holdstrong', 'Palisade', 'Rampart', 'Sukoran'])
    expect(where()).toContain('sort=name')
  })

  it('filters by maker into the old f_mfr address parameter', async () => {
    page('/components/shields')
    await userEvent.selectOptions(screen.getAllByLabelText('Maker')[0], 'Basilisk')
    expect(where()).toContain('f_mfr=Basilisk')
    expect(rowNames()).toEqual(['Palisade', 'Rampart'])
    expect(screen.getByText('2 of 5 shields')).toBeInTheDocument()
  })

  it('keeps old multi-value and exclude filter links working', () => {
    page('/components/shields?f_mfr=Basilisk,Banu')
    expect(rowNames()).toEqual(['Palisade', 'Rampart', 'Sukoran'])
  })

  it('keeps old exclude links working', () => {
    page('/components/shields?fx_mfr=Basilisk')
    expect(rowNames()).toEqual(['FR-66', 'Sukoran', 'Holdstrong'])
  })

  it('filters by size', async () => {
    page('/components/shields')
    await userEvent.selectOptions(screen.getAllByLabelText('Size')[0], '2')
    expect(where()).toContain('f_size=2')
    expect(rowNames()).toEqual(['FR-66', 'Rampart', 'Sukoran'])
  })

  it('searches names and makers', async () => {
    page('/components/shields')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search shields' }), 'seal')
    expect(rowNames()).toEqual(['Holdstrong'])
    expect(where()).toContain('q=seal')
  })

  it('shows an empty state that clears the filters', async () => {
    page('/components/shields?q=nothing-matches')
    expect(screen.getByText('No shields match')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(rowNames()).toHaveLength(5)
  })

  it('opens every number for a component on tap', async () => {
    page('/components/shields')
    await userEvent.click(screen.getByRole('button', { name: 'FR-66' }))
    const sheet = screen.getByRole('dialog', { name: 'FR-66' })
    expect(within(sheet).getByText('Gorgon Defender Industries, Size 2, Grade 1, Military')).toBeInTheDocument()
    expect(within(sheet).getByText('Shield HP')).toBeInTheDocument()
    expect(within(sheet).getByText('Downed regen delay')).toBeInTheDocument()
    expect(within(sheet).getByText('15.4 s')).toBeInTheDocument()
    expect(within(sheet).getByText('Mass')).toBeInTheDocument()
    expect(within(sheet).getByRole('checkbox', { name: 'Compare FR-66' })).toBeInTheDocument()
  })

  it('compares chosen components side by side', async () => {
    page('/components/shields')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Compare FR-66' }))
    expect(screen.getByText('1 of 4 chosen to compare')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Compare Holdstrong' }))
    await userEvent.click(screen.getByRole('button', { name: 'Compare' }))
    const dialog = screen.getByRole('dialog', { name: 'Compare shields' })
    const cmp = within(dialog).getByRole('table', { name: 'Comparison' })
    expect(within(cmp).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(
      expect.arrayContaining([expect.stringContaining('FR-66'), expect.stringContaining('Holdstrong')]),
    )
    const hpRow = within(cmp).getByRole('rowheader', { name: 'Shield HP' }).closest('tr')
    const best = within(hpRow).getByText('best').closest('td')
    expect(best).toHaveTextContent('1,056,000')
  })

  it('allows at most four to compare and clears them', async () => {
    page('/components/shields')
    for (const n of ['FR-66', 'Holdstrong', 'Palisade', 'Rampart']) {
      await userEvent.click(screen.getByRole('checkbox', { name: `Compare ${n}` }))
    }
    expect(screen.getByRole('checkbox', { name: 'Compare Sukoran' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.queryByText(/chosen to compare/)).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Compare Sukoran' })).not.toBeDisabled()
  })

  it('shows a loading state', () => {
    state.byType.shield = { data: null, loading: true, error: null, refetch: vi.fn() }
    page('/components/shields')
    expect(screen.getByText('Loading components')).toBeInTheDocument()
  })

  it('shows an error with a retry', async () => {
    const refetch = vi.fn()
    state.byType.shield = { data: null, loading: false, error: 'boom', refetch }
    page('/components/shields')
    expect(screen.getByRole('alert')).toHaveTextContent("The component list didn't load")
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalled()
  })
})

describe('components config', () => {
  it('gives every type key columns with a format', () => {
    for (const t of ['weapon', 'shield', 'cooler', 'power', 'quantum_drive', 'turret', 'missile', 'sensor']) {
      const cols = keyColumns(t)
      expect(cols.length).toBeGreaterThanOrEqual(2)
      for (const c of cols) expect(typeof c.format).toBe('function')
    }
  })

  it('sorts missing values last in either direction', () => {
    const items = [{ id: 1, v: 2 }, { id: 2, v: null }, { id: 3, v: 5 }]
    expect(sortComponents(items, 'v', 'desc').map((i) => i.id)).toEqual([3, 1, 2])
    expect(sortComponents(items, 'v', 'asc').map((i) => i.id)).toEqual([1, 3, 2])
  })

  it('names filter values in words and drops UNDEFINED', () => {
    const dim = FILTERS.sensor.find((d) => d.key === 'sub_type')
    const opts = filterOptions([{ sub_type: 'MidRangeRadar' }, { sub_type: 'UNDEFINED' }, { sub_type: 'Scanner' }], dim)
    expect(opts).toEqual([{ value: 'MidRangeRadar', label: 'Mid range radar' }, { value: 'Scanner', label: 'Scanner' }])
  })

  it('applies include and exclude parameters', () => {
    const dims = FILTERS.shield
    const items = [{ manufacturer_name: 'A', size: 1 }, { manufacturer_name: 'B', size: 2 }]
    expect(applyFilters(items, dims, new URLSearchParams('f_size=2'))).toEqual([items[1]])
    expect(applyFilters(items, dims, new URLSearchParams('fx_mfr=B'))).toEqual([items[0]])
  })

  it('lists the rebuilt files in the style guard', () => {
    const listed = JSON.parse(readFileSync(resolve(process.cwd(), 'src/ui/rebuilt-files.json'), 'utf8'))
    for (const f of [
      'src/pages/Components/index.jsx',
      'src/pages/Components/componentsConfig.js',
      'src/pages/Components/ComponentTable.jsx',
      'src/pages/Components/ComponentSheet.jsx',
      'src/pages/Components/CompareBar.jsx',
      'src/pages/Components/CompareTable.jsx',
      'src/pages/Components/useCompareSelection.js',
    ]) expect(listed).toContain(f)
  })
})
