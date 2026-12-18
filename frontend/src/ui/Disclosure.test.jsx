import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import Disclosure from './Disclosure'

describe('Disclosure', () => {
  it('shows its content only once opened', () => {
    const { container } = render(<Disclosure summary="Guard" detail="8 items"><p>Helmet</p></Disclosure>)
    expect(screen.getByText('Guard')).toBeInTheDocument()
    expect(screen.getByText('8 items')).toBeInTheDocument()
    expect(screen.queryByText('Helmet')).not.toBeInTheDocument()

    const details = container.querySelector('details')
    details.open = true
    fireEvent(details, new Event('toggle'))
    expect(screen.getByText('Helmet')).toBeInTheDocument()
  })

  it('can start open', () => {
    const { container } = render(<Disclosure summary="Guard" defaultOpen><p>Helmet</p></Disclosure>)
    expect(container.querySelector('details')).toHaveAttribute('open')
    expect(screen.getByText('Helmet')).toBeInTheDocument()
  })
})
