import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

// UX overhaul plan 58: the light/dark switch in the account menu and the phone
// menu. One entry names the theme it switches to; the whole page changes at
// once, the choice stays in this browser and, signed in, goes to the account.

let session = { data: null }
const persist = vi.fn()
vi.mock('../lib/auth-client', () => ({
  useSession: () => session,
  signOut: () => Promise.resolve(),
}))
vi.mock('../hooks/useAPI', () => ({
  useStatus: () => ({ data: { features: {} } }),
  useSiteSearch: () => ({ data: null, loading: false, error: null, refetch: () => {} }),
  usePreferences: () => ({ data: {}, loading: false }),
  setPreferences: (...args) => persist(...args),
}))

const { default: AppShell } = await import('./AppShell')
const { ThemeProvider } = await import('../hooks/useTheme')

const html = () => document.documentElement.getAttribute('data-theme')

function renderShell() {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={['/ships']}>
        <AppShell><p>Page body</p></AppShell>
      </MemoryRouter>
    </ThemeProvider>,
  )
}

async function openAccountMenu() {
  await userEvent.click(screen.getByRole('button', { name: /account menu/i }))
}

beforeEach(() => {
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
  session = { data: null }
  persist.mockReset()
  persist.mockResolvedValue({ ok: true })
})

describe('theme switch', () => {
  it('starts dark for a first-time visitor and offers light', async () => {
    renderShell()
    expect(html()).toBe('dark')
    await openAccountMenu()
    expect(screen.getByRole('menuitem', { name: 'Light theme' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Dark theme' })).not.toBeInTheDocument()
  })

  it('switches the whole page to light at once and keeps it in this browser', async () => {
    renderShell()
    await openAccountMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Light theme' }))
    expect(html()).toBe('light')
    expect(localStorage.getItem('theme')).toBe('light')
    await openAccountMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Dark theme' }))
    expect(html()).toBe('dark')
    expect(localStorage.getItem('theme')).toBe('dark')
  })

  it('opens in light after a reload when light was chosen', () => {
    localStorage.setItem('theme', 'light')
    renderShell()
    expect(html()).toBe('light')
  })

  it('saves the choice to the account when signed in', async () => {
    session = { data: { user: { id: 'u1', name: 'Gavin', role: 'user' } } }
    renderShell()
    await openAccountMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Light theme' }))
    expect(persist).toHaveBeenCalledWith({ theme: 'light' })
  })

  it('does not save to an account when signed out', async () => {
    renderShell()
    await openAccountMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Light theme' }))
    expect(persist).not.toHaveBeenCalled()
  })

  it('is in the phone menu too, and closes the menu when tapped', async () => {
    renderShell()
    await userEvent.click(screen.getByRole('button', { name: 'Menu' }))
    const sheet = screen.getByRole('dialog', { name: 'Menu' })
    const account = within(sheet).getByRole('list', { name: 'Account' })
    await userEvent.click(within(account).getByRole('button', { name: 'Light theme' }))
    expect(html()).toBe('light')
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument()
  })

  it('sets the phone browser bar to the page colour', async () => {
    const meta = document.createElement('meta')
    meta.setAttribute('name', 'theme-color')
    document.head.appendChild(meta)
    renderShell()
    expect(meta.getAttribute('content')).toBe('#15171b')
    await openAccountMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Light theme' }))
    expect(meta.getAttribute('content')).toBe('#eceef1')
    meta.remove()
  })
})
