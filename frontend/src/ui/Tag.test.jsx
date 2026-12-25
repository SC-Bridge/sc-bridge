import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import Tag from './Tag'

describe('Tag', () => {
  it('is a label, not a control, with its explanation on hover', () => {
    render(<Tag title="Same hull in more than one pledge">Duplicate ship</Tag>)
    const tag = screen.getByText('Duplicate ship')
    expect(tag.tagName).toBe('SPAN')
    expect(tag.getAttribute('title')).toBe('Same hull in more than one pledge')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('raises the contrast when strong', () => {
    render(<><Tag>Plain</Tag><Tag strong>Suggested: Melt</Tag></>)
    expect(screen.getByText('Plain').className).toContain('text-ink-muted')
    expect(screen.getByText('Suggested: Melt').className).toContain('border-ink')
  })
})
