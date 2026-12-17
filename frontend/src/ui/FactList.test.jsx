import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import FactList from './FactList'

afterEach(() => vi.restoreAllMocks())

describe('FactList', () => {
  it('shows each fact as a term and its value, with an optional heading', () => {
    render(<FactList title="Speed" items={[{ label: 'SCM speed', value: '220 m/s' }, { label: 'Max speed', value: '1,100 m/s' }]} />)
    expect(screen.getByRole('heading', { name: 'Speed' })).toBeInTheDocument()
    const terms = screen.getAllByRole('term').map((t) => t.textContent)
    const values = screen.getAllByRole('definition').map((d) => d.textContent)
    expect(terms).toEqual(['SCM speed', 'Max speed'])
    expect(values).toEqual(['220 m/s', '1,100 m/s'])
  })

  it('leaves out facts the object does not have, without logging', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(<FactList items={[{ label: 'Mass', value: null }, { label: 'Crew', value: '' }, { label: 'Role', value: 'Fighter' }, { label: 'Hull', value: undefined }]} />)
    expect(screen.getAllByRole('term').map((t) => t.textContent)).toEqual(['Role'])
    expect(warn).not.toHaveBeenCalled()
  })

  it('leaves out and logs a value that cannot be shown', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(<FactList items={[{ label: 'Mass', value: NaN }, { label: 'Role', value: 'Fighter' }]} />)
    expect(screen.queryByText('NaN')).toBeNull()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Mass'))
  })

  it('renders nothing when no fact has a value', () => {
    const { container } = render(<FactList title="Signatures" items={[{ label: 'IR', value: null }]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
