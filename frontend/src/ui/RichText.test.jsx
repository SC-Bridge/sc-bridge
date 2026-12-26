import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import RichText from './RichText'

describe('RichText', () => {
  it('shows the HTML without scripts or event handlers', () => {
    const { container } = render(<RichText html={'<p>Be kind.</p><script>alert(1)</script><img src="x" onerror="alert(2)">'} />)
    expect(screen.getByText('Be kind.')).toBeInTheDocument()
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('img').getAttribute('onerror')).toBeNull()
  })

  it('opens links in a new tab', () => {
    render(<RichText html={'<a href="https://example.com">Our site</a>'} />)
    const link = screen.getByRole('link', { name: 'Our site' })
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('shows nothing for no HTML', () => {
    const { container } = render(<RichText html={null} />)
    expect(container.textContent).toBe('')
  })
})
