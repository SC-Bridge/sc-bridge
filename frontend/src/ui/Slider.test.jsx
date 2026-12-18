import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { useState } from 'react'
import Slider from './Slider'
const FOCUS_RING = 'focus-visible:ring-2'

function Demo({ onChange = () => {}, initial = 500, ...rest }) {
  const [v, setV] = useState(initial)
  return <Slider label="Quality, Barrel" min={0} max={1000} value={v} onChange={(n, how) => { setV(n); onChange(n, how) }} {...rest} />
}

describe('Slider', () => {
  it('is a labelled slider that shows its value as text', () => {
    render(<Demo />)
    const slider = screen.getByRole('slider', { name: 'Quality, Barrel' })
    expect(slider).toHaveAttribute('aria-valuenow', '500')
    expect(slider).toHaveAttribute('aria-valuetext', '500')
    expect(screen.getByText('500', { selector: '[data-slider-value]' })).toBeInTheDocument()
    expect(slider.className).toContain(FOCUS_RING)
    expect(slider.className).toMatch(/\bh-11\b/)
  })

  it('is one stop in the tab order', () => {
    const { container } = render(<Demo />)
    const focusable = container.querySelectorAll('input, button, [tabindex]:not([tabindex="-1"])')
    expect(focusable).toHaveLength(1)
    expect(screen.getByRole('slider')).not.toHaveAttribute('tabIndex', '-1')
  })

  it('moves by one with the arrow keys, by a big step with Page Up and Page Down, and to the ends with Home and End', () => {
    const onChange = vi.fn()
    render(<Demo onChange={onChange} bigStep={50} />)
    const slider = screen.getByRole('slider')
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(slider).toHaveAttribute('aria-valuenow', '501')
    fireEvent.keyDown(slider, { key: 'ArrowDown' })
    expect(slider).toHaveAttribute('aria-valuenow', '500')
    fireEvent.keyDown(slider, { key: 'PageUp' })
    expect(slider).toHaveAttribute('aria-valuenow', '550')
    fireEvent.keyDown(slider, { key: 'PageDown' })
    fireEvent.keyDown(slider, { key: 'PageDown' })
    expect(slider).toHaveAttribute('aria-valuenow', '450')
    fireEvent.keyDown(slider, { key: 'End' })
    expect(slider).toHaveAttribute('aria-valuenow', '1000')
    fireEvent.keyDown(slider, { key: 'ArrowUp' })
    expect(slider).toHaveAttribute('aria-valuenow', '1000')
    fireEvent.keyDown(slider, { key: 'Home' })
    expect(slider).toHaveAttribute('aria-valuenow', '0')
    expect(onChange).toHaveBeenLastCalledWith(0, 'key')
  })

  it('reports a drag as a pointer change', () => {
    const onChange = vi.fn()
    render(<Demo onChange={onChange} />)
    fireEvent.change(screen.getByRole('slider'), { target: { value: '800' } })
    expect(onChange).toHaveBeenCalledWith(800, 'pointer')
  })

  it('formats the value text when asked', () => {
    render(<Demo format={(n) => `Quality ${n}`} />)
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', 'Quality 500')
    expect(screen.getByText('Quality 500')).toBeInTheDocument()
  })
})
