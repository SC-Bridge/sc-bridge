import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import LinkButton from './LinkButton'

// A link that looks like a kit Button: `to` for a page on this site, `href`
// for another site (opens in a new tab).
describe('LinkButton', () => {
  it('links within the site with to', () => {
    render(<MemoryRouter><LinkButton to="/paints?ship=x">Paints</LinkButton></MemoryRouter>)
    const link = screen.getByRole('link', { name: 'Paints' })
    expect(link).toHaveAttribute('href', '/paints?ship=x')
    expect(link).not.toHaveAttribute('target')
  })

  it('opens another site in a new tab, without an opener', () => {
    render(<LinkButton href="https://example.com/a">Store</LinkButton>)
    const link = screen.getByRole('link', { name: /Store/ })
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(link).toHaveTextContent('opens in a new tab')
  })

  it('uses the button variants', () => {
    render(<MemoryRouter><LinkButton to="/" variant="secondary">Home</LinkButton></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Home' }).className).toMatch(/border-line/)
  })
})
