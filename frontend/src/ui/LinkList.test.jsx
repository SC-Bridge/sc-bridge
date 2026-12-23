import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import LinkList from './LinkList'

// Rows that each lead to their own page (UX overhaul plan 22: where an item
// drops, who sells it, what makes it).
const ROWS = Array.from({ length: 12 }, (_, i) => ({
  key: `p${i}`, label: `Place ${i}`, to: `/poi/p${i}`, detail: `Detail ${i}`, value: `${i}%`,
}))
const inRouter = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>)

describe('LinkList', () => {
  it('makes each row a link with its detail and value', () => {
    inRouter(<LinkList label="Places" items={ROWS.slice(0, 2)} />)
    const list = screen.getByRole('list', { name: 'Places' })
    const link = within(list).getByRole('link', { name: /Place 0/ })
    expect(link).toHaveAttribute('href', '/poi/p0')
    expect(within(link).getByText('Detail 0')).toBeInTheDocument()
    expect(within(link).getByText('0%')).toBeInTheDocument()
  })

  it('shows a row without a page as plain text', () => {
    inRouter(<LinkList label="Shops" items={[{ key: 'a', label: 'Kiosk', value: '10 aUEC' }]} />)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('Kiosk')).toBeInTheDocument()
  })

  // UX overhaul plan 33: a shop row leads to the shop, and its place to the place.
  it('links a row and the place on its second line apart', () => {
    inRouter(
      <LinkList
        label="Shops"
        items={[
          { key: 'a', label: 'Tammany and Sons', to: '/poi/shop/tammany', detail: 'Clothing', place: { label: 'Stanton, Hurston, Lorville', to: '/poi/lorville' }, value: '40 items' },
          { key: 'b', label: 'Old kiosk', to: '/poi/shop/old', place: { label: 'Port Olisar' } },
        ]}
      />,
    )
    const shop = screen.getByRole('link', { name: 'Tammany and Sons' })
    expect(shop).toHaveAttribute('href', '/poi/shop/tammany')
    expect(screen.getByRole('link', { name: 'Stanton, Hurston, Lorville' })).toHaveAttribute('href', '/poi/lorville')
    expect(within(shop).queryByText('Stanton, Hurston, Lorville')).toBeNull()
    expect(screen.getByText('Clothing')).toBeInTheDocument()
    expect(screen.getByText('40 items')).toBeInTheDocument()
    expect(screen.getByText('Port Olisar').closest('a')).toBeNull()
    expect(screen.getAllByRole('link')).toHaveLength(3)
  })

  // UX overhaul plan 34: a commodity row shows its best buy and best sell.
  it('shows labelled values on the right of a row', () => {
    inRouter(
      <LinkList
        label="Commodities"
        items={[{ key: 'a', label: 'Agricium', to: '/trade?commodity=agricium', detail: 'Metals', values: [{ label: 'Buy', value: '25.34 aUEC' }, { label: 'Sell', value: 'No price' }] }]}
      />,
    )
    const link = screen.getByRole('link', { name: /Agricium/ })
    expect(link).toHaveAttribute('href', '/trade?commodity=agricium')
    expect(within(link).getByText('Buy')).toBeInTheDocument()
    expect(within(link).getByText('25.34 aUEC')).toBeInTheDocument()
    expect(within(link).getByText('Sell')).toBeInTheDocument()
    expect(within(link).getByText('No price')).toBeInTheDocument()
  })

  it('shows the first rows and a button for the rest', async () => {
    inRouter(<LinkList label="Places" items={ROWS} initial={5} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
    await userEvent.click(screen.getByRole('button', { name: 'Show all 12' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(12)
    await userEvent.click(screen.getByRole('button', { name: 'Show fewer' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
  })

  it('renders nothing with no rows', () => {
    const { container } = inRouter(<LinkList label="Places" items={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
