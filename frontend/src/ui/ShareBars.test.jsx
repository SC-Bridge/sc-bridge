import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import ShareBars from './ShareBars'

const ITEMS = [
  { key: 'a', label: '0 to 200', share: 0.5 },
  { key: 'b', label: '200 to 400', share: 0.3 },
  { key: 'c', label: '400 to 600', share: 0 },
]

describe('ShareBars', () => {
  it('names each band and gives its share in words, not only as a bar', () => {
    render(<ShareBars label="Quality" items={ITEMS} />)
    const list = screen.getByRole('list', { name: 'Quality' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows.map((r) => r.textContent)).toEqual(['0 to 20050%', '200 to 40030%', '400 to 6000%'])
  })

  it('draws bars against the largest share, hidden from screen readers', () => {
    const { container } = render(<ShareBars label="Quality" items={ITEMS} />)
    const bars = [...container.querySelectorAll('[data-bar]')]
    expect(bars.map((b) => b.style.width)).toEqual(['100%', '60%', '0%'])
    expect(bars.every((b) => b.closest('[aria-hidden="true"]'))).toBe(true)
  })

  it('leaves out a share it cannot show and says so', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(<ShareBars label="Quality" items={[...ITEMS, { key: 'd', label: 'Broken', share: NaN }]} />)
    expect(screen.queryByText('Broken')).toBeNull()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('renders nothing with no shares', () => {
    const { container } = render(<ShareBars label="Quality" items={[]} />)
    expect(container.firstChild).toBeNull()
  })
})
