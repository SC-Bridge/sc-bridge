import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Stepper from './Stepper'

// A count a player sets one step at a time (UX overhaul plan 21: items
// collected, builds made).

describe('Stepper', () => {
  it('is a named group with the count and two 44 px buttons', () => {
    render(<Stepper label="Collected, Arrowhead" value={2} onChange={() => {}} />)
    const group = screen.getByRole('group', { name: 'Collected, Arrowhead' })
    expect(group).toHaveTextContent('2')
    const less = screen.getByRole('button', { name: 'One fewer, Collected, Arrowhead' })
    const more = screen.getByRole('button', { name: 'One more, Collected, Arrowhead' })
    expect(less.className).toContain('h-11')
    expect(more.className).toContain('w-11')
  })

  it('steps the count down and up', async () => {
    const onChange = vi.fn()
    render(<Stepper label="Collected" value={2} onChange={onChange} />)
    await userEvent.click(screen.getByRole('button', { name: 'One more, Collected' }))
    expect(onChange).toHaveBeenLastCalledWith(3)
    await userEvent.click(screen.getByRole('button', { name: 'One fewer, Collected' }))
    expect(onChange).toHaveBeenLastCalledWith(1)
  })

  it('cannot go below the minimum or above the maximum', () => {
    const { rerender } = render(<Stepper label="Collected" value={0} onChange={() => {}} />)
    expect(screen.getByRole('button', { name: 'One fewer, Collected' })).toBeDisabled()
    rerender(<Stepper label="Collected" value={5} max={5} onChange={() => {}} />)
    expect(screen.getByRole('button', { name: 'One more, Collected' })).toBeDisabled()
  })

  it('shows a visible label when given one', () => {
    render(<Stepper label="Collected, Arrowhead" visibleLabel="Collected" value={1} onChange={() => {}} />)
    expect(screen.getByText('Collected')).toBeInTheDocument()
  })
})
