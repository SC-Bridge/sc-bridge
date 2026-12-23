import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import DataTable from './DataTable'

// A table of figures (UX overhaul plan 34: a commodity's prices at each
// place). From sm up it is a table; on phones each row is a list of labelled
// values. Both are in the page; CSS shows one.
const COLUMNS = [
  { key: 'place', label: 'Place' },
  { key: 'buy', label: 'Buy', align: 'right' },
  { key: 'sell', label: 'Sell', align: 'right' },
]
const ROWS = [
  { key: 'a', place: 'Levski', buy: '1.12 aUEC', sell: null },
  { key: 'b', place: 'Lorville', buy: null, sell: '2.40 aUEC' },
]
const inRouter = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>)

describe('DataTable', () => {
  it('is a table with a header row and one row per entry', () => {
    inRouter(<DataTable label="Prices" columns={COLUMNS} rows={ROWS} />)
    const table = screen.getByRole('table', { name: 'Prices' })
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Place', 'Buy', 'Sell'])
    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(3)
    expect(within(rows[1]).getAllByRole('cell').map((c) => c.textContent)).toEqual(['Levski', '1.12 aUEC', 'None'])
  })

  it('names an empty value instead of leaving it blank', () => {
    inRouter(<DataTable label="Prices" columns={COLUMNS} rows={ROWS} empty="No price" />)
    const table = screen.getByRole('table', { name: 'Prices' })
    expect(within(table).getAllByText('No price')).toHaveLength(2)
  })

  it('has a phone list with each value labelled', () => {
    inRouter(<DataTable label="Prices" columns={COLUMNS} rows={ROWS} />)
    const list = screen.getByRole('list', { name: 'Prices' })
    const first = within(list).getAllByRole('listitem')[0]
    expect(within(first).getByText('Levski')).toBeInTheDocument()
    expect(within(first).getByText('Buy')).toBeInTheDocument()
    expect(within(first).getByText('1.12 aUEC')).toBeInTheDocument()
  })

  it('takes a node as a value, such as a link', () => {
    inRouter(<DataTable label="Prices" columns={COLUMNS} rows={[{ key: 'a', place: <a href="/poi/levski">Levski</a>, buy: '1 aUEC', sell: '2 aUEC' }]} />)
    expect(within(screen.getByRole('table')).getByRole('link', { name: 'Levski' })).toHaveAttribute('href', '/poi/levski')
  })

  it('renders nothing with no rows', () => {
    const { container } = inRouter(<DataTable label="Prices" columns={COLUMNS} rows={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
