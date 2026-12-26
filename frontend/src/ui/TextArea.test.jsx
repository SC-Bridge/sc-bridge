import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TextArea from './TextArea'
import Markdown from './Markdown'

// Longer text in and out (UX overhaul plan 45, Insights' AI analysis).
describe('TextArea', () => {
  function Demo(props) {
    const [v, setV] = useState('')
    return <TextArea label="Anything else" value={v} onChange={setV} {...props} />
  }

  it('is a labelled box that reports what is typed', async () => {
    render(<Demo />)
    const box = screen.getByRole('textbox', { name: 'Anything else' })
    await userEvent.type(box, 'mining')
    expect(box).toHaveValue('mining')
    expect(box.className).toContain('focus-visible:ring-2')
  })

  it('says how much room is used when there is a limit', async () => {
    render(<Demo maxLength={1000} />)
    expect(screen.getByText('0 of 1,000 characters')).toBeInTheDocument()
    await userEvent.type(screen.getByRole('textbox'), 'abc')
    expect(screen.getByText('3 of 1,000 characters')).toBeInTheDocument()
    expect(screen.getByRole('textbox')).toHaveAccessibleDescription('3 of 1,000 characters')
  })
})

describe('Markdown', () => {
  it('draws headings, lists and tables, with links opening in a new tab', () => {
    render(<Markdown>{'## Gaps\n\n- No refuel\n\n[ships](/ships)\n\n| Role | Ships |\n|---|---|\n| Cargo | 3 |'}</Markdown>)
    expect(screen.getByRole('heading', { level: 2, name: 'Gaps' })).toBeInTheDocument()
    expect(screen.getByRole('listitem')).toHaveTextContent('No refuel')
    expect(screen.getByRole('link', { name: 'ships' })).toHaveAttribute('target', '_blank')
    expect(screen.getByRole('cell', { name: '3' })).toBeInTheDocument()
  })

  it('drops raw HTML', () => {
    const { container } = render(<Markdown>{'<script>alert(1)</script><img src=x onerror="alert(1)">'}</Markdown>)
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('[onerror]')).toBeNull()
  })
})
