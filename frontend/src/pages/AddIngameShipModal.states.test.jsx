import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render as rtlRender, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AddIngameShipModal from './AddIngameShipModal'

const render = (ui) => rtlRender(<MemoryRouter>{ui}</MemoryRouter>)

// The ship list's loading, error and empty states (UX overhaul plan 41).
const api = vi.hoisted(() => ({ ships: { data: undefined, loading: true, error: null, refetch: () => {} } }))

vi.mock('../hooks/useAPI', () => ({
  useShips: () => api.ships,
  useStatus: () => ({ data: { features: {} } }),
  useRsiAccounts: () => ({ data: undefined }),
  addIngameShip: vi.fn(),
}))

describe('AddIngameShipModal ship list states', () => {
  beforeEach(() => {
    api.ships = { data: undefined, loading: true, error: null, refetch: vi.fn() }
  })

  it('says the ships are loading before the list arrives', () => {
    render(<AddIngameShipModal onClose={() => {}} />)
    expect(screen.getByText('Loading ships')).toBeTruthy()
    expect(screen.queryByText(/No ship matches/)).toBeNull()
  })

  it('offers a retry when the ship list fails to load', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    api.ships = { data: undefined, loading: false, error: new Error('boom'), refetch: vi.fn() }
    render(<AddIngameShipModal onClose={() => {}} />)
    expect(screen.getByText("The ship list didn't load")).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(api.ships.refetch).toHaveBeenCalled()
    err.mockRestore()
  })

  it('names the search only when there is one', () => {
    api.ships = { data: [{ id: 5, name: 'Carrack' }], loading: false, error: null, refetch: vi.fn() }
    render(<AddIngameShipModal onClose={() => {}} />)
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search ships' }), { target: { value: 'zzz' } })
    expect(screen.getByText('No ship matches “zzz”.')).toBeTruthy()
  })
})
