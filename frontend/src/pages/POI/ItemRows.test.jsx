import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ItemRows from './ItemRows'

const rows = [
  { key: 'a', name: 'Arrowhead', values: [{ label: 'Buy', value: '12,500 aUEC' }, { label: 'Sell', value: '6,000 aUEC' }] },
  { key: 'b', name: 'Gallant', values: [{ label: 'Buy', value: '900 aUEC' }, { label: 'Sell', value: null }] },
]

describe('ItemRows', () => {
  it('lines rows up: every value sits in a fixed-width, right-aligned column, a missing one reading None', () => {
    render(<MemoryRouter><ItemRows label="Stock" rows={rows} /></MemoryRouter>)
    const gallant = screen.getByText('Gallant').closest('li')
    const cells = [...gallant.querySelectorAll('dl > div')]
    expect(cells.map((c) => c.querySelector('dt').textContent)).toEqual(['Buy', 'Sell'])
    expect(within(cells[1]).getByText('None')).toBeInTheDocument()
    for (const c of cells) {
      expect(c.className).toMatch(/(^|\s)sm:w-\S+(\s|$)/)
      expect(c.className).toMatch(/(^|\s)sm:items-end(\s|$)/)
    }
  })
})
