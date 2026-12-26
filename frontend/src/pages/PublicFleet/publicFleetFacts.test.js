import { describe, it, expect, vi } from 'vitest'
import { readView, shipCount, shipFacts, usableShips } from './publicFleetFacts'

const side = { hash: 'abc', width: 2048, height: 512, view: 'side' }

describe('readView', () => {
  it('takes the view from the address first', () => {
    expect(readView(new URLSearchParams('view=list'), [{ vehicle_name: 'A', side_render: side, length: 10 }])).toBe('list')
    expect(readView(new URLSearchParams('view=lineup'), [])).toBe('lineup')
  })

  it('opens on the line-up when any ship can be drawn, else the list', () => {
    expect(readView(new URLSearchParams(), [{ vehicle_name: 'A', side_render: side, length: 10 }])).toBe('lineup')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(readView(new URLSearchParams(), [{ vehicle_name: 'A', side_render: null, length: 10 }])).toBe('list')
    warn.mockRestore()
  })
})

describe('usableShips', () => {
  it('leaves out and logs a ship with no name or page', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(usableShips([{ vehicle_name: 'Idris', vehicle_slug: 'idris' }, { vehicle_name: 'X' }, null]).map((s) => s.vehicle_slug)).toEqual(['idris'])
    expect(warn).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })
})

describe('shipFacts', () => {
  it('reads the facts in words and leaves out empty ones', () => {
    expect(shipFacts({ size_label: 'large', focus: 'Exploration', production_status: 'flight_ready', insurance_label: 'Lifetime Insurance', is_lifetime: 1 }))
      .toEqual([
        { label: 'Size', value: 'Large' },
        { label: 'Role', value: 'Exploration' },
        { label: 'Status', value: 'Flight ready' },
        { label: 'Insurance', value: 'Lifetime' },
      ])
    expect(shipFacts({})).toEqual([])
  })
})

describe('shipCount', () => {
  it('counts ships', () => {
    expect(shipCount(1)).toBe('1 ship')
    expect(shipCount(1200)).toBe('1,200 ships')
  })
})
