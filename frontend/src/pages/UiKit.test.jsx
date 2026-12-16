import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen, within } from '@testing-library/react'
import UiKit from './UiKit'

// Kit preview (UX overhaul plan 07): every control, dark and light side by side.

describe('UiKit preview', () => {
  it('shows a dark and a light panel', () => {
    render(<UiKit />)
    expect(screen.getByRole('region', { name: 'Dark theme' })).toHaveAttribute('data-theme', 'dark')
    expect(screen.getByRole('region', { name: 'Light theme' })).toHaveAttribute('data-theme', 'light')
  })

  it.each(['Dark theme', 'Light theme'])('%s shows every control', (name) => {
    render(<UiKit />)
    const panel = within(screen.getByRole('region', { name }))
    for (const label of ['Primary', 'Secondary', 'Quiet']) panel.getByRole('button', { name: label })
    panel.getByRole('button', { name: 'Open filters' })
    panel.getByRole('button', { name: 'Legendary' })
    panel.getByRole('tablist')
    panel.getByRole('radiogroup')
    panel.getByRole('searchbox')
    panel.getByRole('combobox')
    panel.getByRole('checkbox')
    panel.getByRole('switch')
  })

  it('is in the style guard list', () => {
    const listed = JSON.parse(readFileSync(resolve(process.cwd(), 'src/ui/rebuilt-files.json'), 'utf8'))
    expect(listed).toContain('src/pages/UiKit.jsx')
  })
})

describe('theme tokens can be scoped to an element', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8')
  it.each(['dark', 'light'])('%s tokens apply to any element with data-theme', (theme) => {
    expect(css).toMatch(new RegExp(`(^|[\\s,])\\[data-theme="${theme}"\\]\\s*[,{]`, 'm'))
  })
})
