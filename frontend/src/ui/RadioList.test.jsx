import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import RadioList from './RadioList'

const OPTIONS = [
  { value: null, label: 'LIVE', description: 'The released patch' },
  { value: '5.0.1-ptu', label: 'PTU 5.0.1' },
]

describe('RadioList', () => {
  it('is a named group of native radios, each with its description', () => {
    render(<RadioList legend="Game data" name="channel" options={OPTIONS} value={null} onChange={() => {}} />)
    expect(screen.getByRole('group', { name: 'Game data' })).toBeInTheDocument()
    const live = screen.getByRole('radio', { name: 'LIVE' })
    expect(live).toBeChecked()
    expect(live).toHaveAttribute('value', '')
    expect(live).toHaveAccessibleDescription('The released patch')
    expect(screen.getByRole('radio', { name: 'PTU 5.0.1' })).not.toBeChecked()
  })

  it('hands back the chosen value, null included', () => {
    const onChange = vi.fn()
    const { rerender } = render(<RadioList legend="Game data" name="channel" options={OPTIONS} value={null} onChange={onChange} />)
    fireEvent.click(screen.getByRole('radio', { name: 'PTU 5.0.1' }))
    expect(onChange).toHaveBeenLastCalledWith('5.0.1-ptu')
    rerender(<RadioList legend="Game data" name="channel" options={OPTIONS} value="5.0.1-ptu" onChange={onChange} />)
    fireEvent.click(screen.getByRole('radio', { name: 'LIVE' }))
    expect(onChange).toHaveBeenLastCalledWith(null)
  })

  it('draws a preview line in its own style, hidden from screen readers', () => {
    render(<RadioList legend="Font" name="font" value="a" onChange={() => {}} options={[{ value: 'a', label: 'Lexend', preview: 'Sample', previewStyle: { fontFamily: 'Lexend' } }]} />)
    const sample = screen.getByText('Sample')
    expect(sample).toHaveAttribute('aria-hidden', 'true')
    expect(sample.style.fontFamily).toBe('Lexend')
  })
})
