import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Pagination from './Pagination'

describe('Pagination', () => {
  it('says where you are and moves by one page or to either end', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Pagination page={3} pageCount={5} onChange={onChange} />)
    const nav = screen.getByRole('navigation', { name: 'Pages' })
    expect(nav.textContent).toContain('Page 3 of 5')
    for (const [name, to] of [['First page', 1], ['Previous page', 2], ['Next page', 4], ['Last page', 5]]) {
      await user.click(screen.getByRole('button', { name }))
      expect(onChange).toHaveBeenLastCalledWith(to)
    }
  })

  it('disables the way back on the first page and the way on at the last', () => {
    const { rerender } = render(<Pagination page={1} pageCount={2} onChange={() => {}} />)
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'First page' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled()
    rerender(<Pagination page={2} pageCount={2} onChange={() => {}} />)
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Last page' })).toBeDisabled()
  })

  it('renders nothing for a single page', () => {
    const { container } = render(<Pagination page={1} pageCount={1} onChange={() => {}} />)
    expect(container).toBeEmptyDOMElement()
  })
})
