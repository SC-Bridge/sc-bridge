import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import QualitySlider, { snapValue } from './QualitySlider'

describe('QualitySlider', () => {
  it('snaps near a snap point', () => {
    expect(snapValue(248)).toBe(250)
    expect(snapValue(500)).toBe(500)
    expect(snapValue(123)).toBe(123)
  })
  it('renders the slot name + resource and reports changes', () => {
    const onChange = vi.fn()
    render(<QualitySlider slot={{ name: 'Barrel', resource_name: 'Iron', slot_type: 'resource' }} value={500} onChange={onChange} />)
    expect(screen.getByText('Barrel')).toBeInTheDocument()
    expect(screen.getByText('Iron')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('slider'), { target: { value: '800' } })
    expect(onChange).toHaveBeenCalledWith(800)
  })

  // One tab stop per material, and that stop is the slider itself: arrow
  // keys move it by one, so a near miss of a snap point is not pulled onto it.
  it('is one tab stop, the slider, and moves by keyboard without snapping', () => {
    const onChange = vi.fn()
    const { container } = render(
      <QualitySlider slot={{ name: 'Barrel', resource_name: 'Iron', slot_type: 'resource' }} value={249} onChange={onChange} />,
    )
    expect(container.querySelectorAll('input, button, [tabindex]:not([tabindex="-1"])')).toHaveLength(1)
    const slider = screen.getByRole('slider', { name: 'Quality, Barrel' })
    expect(slider).toHaveAttribute('aria-valuetext', '249')
    fireEvent.keyDown(slider, { key: 'ArrowLeft' })
    expect(onChange).toHaveBeenCalledWith(248)
  })
})
