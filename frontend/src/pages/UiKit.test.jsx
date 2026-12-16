import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import UiKitPage from './UiKit'

// The page sits inside the app's router; Breadcrumb needs one.
const UiKit = () => <MemoryRouter><UiKitPage /></MemoryRouter>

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
    panel.getByRole('combobox', { name: 'Sort by' })
    panel.getByRole('combobox', { name: 'Order by' })
    panel.getByRole('checkbox', { name: 'Owned only' })
    panel.getByRole('checkbox', { name: 'Flight ready only' })
    panel.getByRole('switch')
    panel.getByRole('button', { name: 'Account' })
    panel.getByRole('button', { name: 'Open dialog' })
    panel.getByRole('button', { name: 'Open sheet' })
    panel.getByRole('navigation', { name: 'Breadcrumb' })
    panel.getByRole('heading', { level: 1, name: 'Ships' })
    panel.getByRole('button', { name: 'Filters' })
    panel.getByRole('heading', { name: 'No ships in your fleet yet' })
    panel.getByRole('alert')
    expect(panel.getAllByRole('status').map((s) => s.dataset.shape)).toEqual(['list', 'grid', 'detail'])
    expect(panel.getAllByRole('heading', { level: 3, name: 'Carrack' })).toHaveLength(2)
    expect(panel.getAllByRole('heading', { level: 1, name: 'Carrack' })).toHaveLength(1)
    expect(panel.getAllByText('Ship with no render', { selector: 'span' }).length).toBeGreaterThan(0)
  })

  it('opens an overlay inside its own panel so it keeps that theme', async () => {
    const user = userEvent.setup()
    render(<UiKit />)
    const light = screen.getByRole('region', { name: 'Light theme' })
    await user.click(within(light).getByRole('button', { name: 'Open sheet' }))
    expect(light.contains(screen.getByRole('dialog', { name: 'Filters' }))).toBe(true)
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
