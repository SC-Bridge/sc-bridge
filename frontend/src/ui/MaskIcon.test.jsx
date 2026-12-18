import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import MaskIcon from './MaskIcon'

describe('MaskIcon', () => {
  it('paints a one-colour SVG in the current text colour, hidden from screen readers', () => {
    const { container } = render(<MaskIcon src="/inventory-assets/icon_common_helmet.svg" className="h-8 w-8 text-ink-muted" />)
    const icon = container.querySelector('[data-icon]')
    expect(icon).toHaveAttribute('data-icon', '/inventory-assets/icon_common_helmet.svg')
    expect(icon).toHaveAttribute('aria-hidden', 'true')
    expect(icon.className).toMatch(/\bbg-current\b/)
    expect(icon.className).toMatch(/\bh-8\b/)
    expect(icon.style.maskImage || icon.style.webkitMaskImage).toContain('icon_common_helmet.svg')
  })

  it('is read as an image when it has a label', () => {
    render(<MaskIcon src="/a.svg" label="Barrel" />)
    expect(screen.getByRole('img', { name: 'Barrel' })).toHaveAttribute('data-icon', '/a.svg')
  })
})
