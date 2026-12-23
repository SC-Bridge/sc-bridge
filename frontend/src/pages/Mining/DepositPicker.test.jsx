import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import DepositPicker from './DepositPicker'

// On kit selects since UX overhaul plan 37: picking is a change on the select.
const rock = () => screen.getByRole('combobox', { name: 'Rock' })
const dominant = () => screen.getByRole('combobox', { name: /dominant element/i })
const optionLabels = (select) => [...select.querySelectorAll('option')].map((o) => o.textContent)

// Note: in real data the `name` column mirrors the LOCALIZED deposit_name
// across every variant of a deposit — the dominant-element regex must
// operate on `class_name`, not `name`. See feedback memory:
// match-class-name-not-localized-name.
const FIXTURE_COMPOSITIONS = [
  { uuid: 'c-atacamite',         class_name: 'Atacamite',         name: 'Atacamite Deposit', deposit_name: 'Atacamite Deposit' },
  { uuid: 'c-atacamite-iron',    class_name: 'Atacamite_Iron',    name: 'Atacamite Deposit', deposit_name: 'Atacamite Deposit' },
  { uuid: 'c-atacamite-copper',  class_name: 'Atacamite_Copper',  name: 'Atacamite Deposit', deposit_name: 'Atacamite Deposit' },
  { uuid: 'c-asteroid-ctype',    class_name: 'Asteroid_CType',    name: 'Asteroid (C-Type)', deposit_name: 'Asteroid (C-Type)' },
]

describe('DepositPicker', () => {
  it('lists distinct deposit_names alphabetically', () => {
    const onChange = vi.fn()
    render(<DepositPicker compositions={FIXTURE_COMPOSITIONS} value={{}} onChange={onChange} />)
    expect(optionLabels(rock())).toEqual(['Choose the rock you scanned', 'Asteroid (C-Type)', 'Atacamite Deposit'])
  })

  it('picking a deposit fires onChange with { compositionUuid: null, depositName } in generic mode', () => {
    const onChange = vi.fn()
    render(<DepositPicker compositions={FIXTURE_COMPOSITIONS} value={{}} onChange={onChange} />)
    fireEvent.change(rock(), { target: { value: 'Atacamite Deposit' } })
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ depositName: 'Atacamite Deposit', compositionUuid: null }),
    )
  })

  it('shows dominant-element drill-in only when a deposit is selected', () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <DepositPicker compositions={FIXTURE_COMPOSITIONS} value={{}} onChange={onChange} />,
    )
    expect(screen.queryByRole('combobox', { name: /dominant element/i })).toBeNull()

    rerender(
      <DepositPicker
        compositions={FIXTURE_COMPOSITIONS}
        value={{ depositName: 'Atacamite Deposit', compositionUuid: null }}
        onChange={onChange}
      />,
    )
    expect(dominant()).toBeInTheDocument()
  })

  it('picking a dominant element fires onChange with the variant compositionUuid', () => {
    const onChange = vi.fn()
    render(
      <DepositPicker
        compositions={FIXTURE_COMPOSITIONS}
        value={{ depositName: 'Atacamite Deposit', compositionUuid: null }}
        onChange={onChange}
      />,
    )
    fireEvent.change(dominant(), { target: { value: 'c-atacamite-iron' } })
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ compositionUuid: 'c-atacamite-iron' }),
    )
  })

  it('disambiguates colliding element labels with rock_type context', () => {
    // Iron (Ore) has two compositions with the same dominant element but
    // different rock_types — the dropdown must render distinguishable labels.
    const onChange = vi.fn()
    const compositions = [
      { uuid: 'c-iron-asd',  class_name: 'CommonShipMineablesAsteroid_Iron', rock_type: 'asteroid_ship', name: 'Iron (Ore)', deposit_name: 'Iron (Ore)' },
      { uuid: 'c-iron-surf', class_name: 'CommonShipMineables_Iron',         rock_type: 'surface_ship',  name: 'Iron (Ore)', deposit_name: 'Iron (Ore)' },
    ]
    render(
      <DepositPicker
        compositions={compositions}
        value={{ depositName: 'Iron (Ore)', compositionUuid: null }}
        onChange={onChange}
      />,
    )
    expect(optionLabels(dominant())).toEqual(['Any variant', 'Iron (Asteroid)', 'Iron (Surface)'])
  })
})
