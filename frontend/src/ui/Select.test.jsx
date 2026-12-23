import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import Select from './Select'

describe('Select', () => {
  it('names the control by its label and reports the chosen value', () => {
    const onChange = vi.fn()
    render(<Select label="Ship" value="a" onChange={onChange} options={[{ value: 'a', label: 'Prospector' }, { value: 'b', label: 'MOLE' }]} />)
    fireEvent.change(screen.getByRole('combobox', { name: 'Ship' }), { target: { value: 'b' } })
    expect(onChange).toHaveBeenCalledWith('b')
  })

  it('puts options with a group under a labelled group', () => {
    render(
      <Select
        label="Module"
        value=""
        onChange={() => {}}
        options={[
          { value: '', label: 'None' },
          { label: 'Active', options: [{ value: '1', label: 'Surge' }] },
          { label: 'Passive', options: [{ value: '2', label: 'Rieger MK3' }, { value: '3', label: 'Focus MK1' }] },
        ]}
      />,
    )
    const groups = screen.getAllByRole('group')
    expect(groups.map((g) => g.getAttribute('label'))).toEqual(['Active', 'Passive'])
    expect(within(groups[1]).getAllByRole('option').map((o) => o.textContent)).toEqual(['Rieger MK3', 'Focus MK1'])
    expect(screen.getAllByRole('option')).toHaveLength(4)
  })
})
