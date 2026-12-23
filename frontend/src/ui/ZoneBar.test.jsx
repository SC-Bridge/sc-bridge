import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import ZoneBar from './ZoneBar'

describe('ZoneBar', () => {
  it('draws each zone at its place along the scale, for the eye only', () => {
    const { container } = render(
      <ZoneBar zones={[{ key: 'window', from: 0.4, to: 0.55 }, { key: 'danger', from: 0.9, to: 1, tone: 'muted' }]} />,
    )
    const bar = container.firstChild
    expect(bar.getAttribute('aria-hidden')).toBe('true')
    const zones = [...container.querySelectorAll('[data-zone]')]
    expect(zones.map((z) => [z.dataset.zone, z.style.left, z.style.width])).toEqual([
      ['window', '40%', '15%'],
      ['danger', '90%', '10%'],
    ])
    expect(zones[0].className).toContain('bg-accent')
    expect(zones[1].className).toContain('bg-ink-muted')
  })

  it('keeps zones inside the scale and leaves out one it cannot place', () => {
    const { container } = render(<ZoneBar zones={[{ key: 'a', from: -0.2, to: 1.4 }, { key: 'b', from: NaN, to: 0.5 }]} />)
    const zones = [...container.querySelectorAll('[data-zone]')]
    expect(zones.map((z) => [z.style.left, z.style.width])).toEqual([['0%', '100%']])
  })
})
