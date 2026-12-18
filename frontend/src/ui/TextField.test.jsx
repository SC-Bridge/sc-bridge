import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TextField from './TextField'

// A labelled text or number box (UX overhaul plan 22, the price report form).
describe('TextField', () => {
  function Demo(props) {
    const [v, setV] = useState('')
    return <TextField label="Buy price" unit="aUEC" value={v} onChange={setV} {...props} />
  }

  it('is a labelled input that reports what is typed', async () => {
    render(<Demo type="number" />)
    const box = screen.getByRole('spinbutton', { name: 'Buy price (aUEC)' })
    await userEvent.type(box, '1200')
    expect(box).toHaveValue(1200)
    expect(box.className).toContain('focus-visible:ring-2')
    expect(box.className).toMatch(/\bmin-h-11\b/)
  })

  it('shows the unit beside the label', () => {
    render(<Demo />)
    expect(screen.getByText('Buy price (aUEC)')).toBeInTheDocument()
  })
})
