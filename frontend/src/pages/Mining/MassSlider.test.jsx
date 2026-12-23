// The rock mass control on the kit Slider (UX overhaul plan 37). The old test
// that kept the slider out of the tab order is gone on purpose: plan 37 asks
// for every slider to work by keyboard, and Gavin chose slider + typed box.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import MassSlider from './MassSlider'

const baseProps = {
  min: 0,
  max: 10000,
  step: 50,
  defaultValue: 1000,
  label: 'Rock mass',
}

describe('MassSlider', () => {
  it('fires onChange live when the slider moves', () => {
    const onChange = vi.fn()
    render(<MassSlider {...baseProps} value={1000} onChange={onChange} />)
    fireEvent.change(screen.getByRole('slider', { name: 'Rock mass' }), { target: { value: '2500' } })
    expect(onChange).toHaveBeenCalledWith(2500)
  })

  it('moves by step on the arrow keys and by ten steps on Page Up', () => {
    const onChange = vi.fn()
    render(<MassSlider {...baseProps} value={1000} onChange={onChange} />)
    const slider = screen.getByRole('slider', { name: 'Rock mass' })
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    fireEvent.keyDown(slider, { key: 'PageUp' })
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([1050, 1500])
  })

  it('shows its value as text', () => {
    render(<MassSlider {...baseProps} value={3200} onChange={() => {}} />)
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('3,200')
    expect(screen.getByText('3,200')).toBeTruthy()
  })

  it('commits typed text on Enter', () => {
    const onChange = vi.fn()
    render(<MassSlider {...baseProps} value={1000} onChange={onChange} />)
    const box = screen.getByRole('textbox', { name: 'Exact number' })
    box.focus()
    fireEvent.change(box, { target: { value: '9000' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith(9000)
  })

  it('clamps a committed value above max down to max', () => {
    const onChange = vi.fn()
    render(<MassSlider {...baseProps} value={1000} onChange={onChange} />)
    const box = screen.getByRole('textbox')
    box.focus()
    fireEvent.change(box, { target: { value: '999999' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith(10000)
  })

  it('reverts silently on invalid text without firing onChange', () => {
    const onChange = vi.fn()
    render(<MassSlider {...baseProps} value={1000} onChange={onChange} />)
    const box = screen.getByRole('textbox')
    box.focus()
    fireEvent.change(box, { target: { value: 'abc' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onChange).not.toHaveBeenCalled()
    expect(box).toHaveValue('1000')
  })

  it('shows the prop value in the box when not editing', () => {
    render(<MassSlider {...baseProps} value={3200} onChange={() => {}} />)
    expect(screen.getByRole('textbox')).toHaveValue('3200')
  })

  it('offers a reset only away from the default', () => {
    const onChange = vi.fn()
    const { rerender } = render(<MassSlider {...baseProps} value={1000} onChange={onChange} />)
    expect(screen.queryByRole('button', { name: /reset/i })).toBeNull()
    rerender(<MassSlider {...baseProps} value={4000} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Reset to 1,000' }))
    expect(onChange).toHaveBeenCalledWith(1000)
  })
})
