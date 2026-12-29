import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import AppShell from './AppShell'

// UX overhaul plan 12: the app shell below the phone breakpoint (768 px,
// Tailwind md). jsdom has no layout, so which controls show at which width is
// checked on their classes; the menu sheet is driven for real.

let session = { data: null }
let status = { data: { features: {} } }
const signOut = vi.fn(() => Promise.resolve())
vi.mock('../lib/auth-client', () => ({
  useSession: () => session,
  signOut: () => signOut(),
}))
vi.mock('../hooks/useAPI', () => ({
  useStatus: () => status,
  useSiteSearch: () => ({ data: null, loading: false, error: null, refetch: () => {} }),
}))

function Where() {
  const { pathname } = useLocation()
  return <p data-testid="where">{pathname}</p>
}

function renderShell(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppShell><Where /></AppShell>
    </MemoryRouter>,
  )
}

const hasClasses = (el, ...names) => names.every((n) => el.className.split(/\s+/).includes(n))

async function openMenu() {
  await userEvent.click(screen.getByRole('button', { name: 'Menu' }))
  return screen.getByRole('dialog', { name: 'Menu' })
}

beforeEach(() => {
  session = { data: null }
  status = { data: { features: {} } }
  signOut.mockClear()
})

describe('phone top bar', () => {
  it('keeps the areas and account menu for md and up only', () => {
    renderShell('/ships')
    expect(hasClasses(screen.getByRole('navigation', { name: 'Areas' }), 'hidden', 'md:block')).toBe(true)
    const account = screen.getByRole('button', { name: /account menu/i })
    expect(account.closest('[data-shell="desktop-only"]')).not.toBeNull()
  })

  it('shows a search button and a menu button below md only', () => {
    renderShell('/ships')
    const phone = screen.getByRole('button', { name: 'Menu' }).closest('[data-shell="phone-only"]')
    expect(phone).not.toBeNull()
    expect(hasClasses(phone, 'md:hidden')).toBe(true)
    expect(within(phone).getByRole('button', { name: /search/i })).toBeInTheDocument()
  })
})

describe('phone menu sheet', () => {
  it('lists the five areas with their pages expanded', async () => {
    renderShell('/ships')
    const sheet = await openMenu()
    expect(within(sheet).getAllByRole('heading', { level: 3 }).map((h) => h.textContent))
      .toEqual(['Ships', 'Gear', 'The verse', 'My hangar', 'Orgs'])
    const verse = within(sheet).getByRole('list', { name: 'The verse' })
    expect(within(verse).getAllByRole('link').map((a) => a.textContent)).toEqual(
      ['Locations', 'Missions', 'Shops', 'Trade', 'Mining', 'Careers and roles', 'Law system'],
    )
  })

  it('marks the current page', async () => {
    renderShell('/missions/some-mission')
    const sheet = await openMenu()
    expect(within(sheet).getByRole('link', { name: 'Missions' })).toHaveAttribute('aria-current', 'page')
    expect(within(sheet).getByRole('link', { name: 'Shops' })).not.toHaveAttribute('aria-current')
  })

  it('lists flagged pages only while their flag is on', async () => {
    const { unmount } = renderShell('/')
    let sheet = await openMenu()
    expect(within(sheet).queryByRole('link', { name: 'Hangar cleanup' })).not.toBeInTheDocument()
    unmount()
    status = { data: { features: { hangarCleanup: true } } }
    renderShell('/')
    sheet = await openMenu()
    expect(within(sheet).getByRole('link', { name: 'Hangar cleanup' })).toBeInTheDocument()
  })

  it('closes and opens the page when a page is tapped', async () => {
    renderShell('/ships')
    const sheet = await openMenu()
    await userEvent.click(within(sheet).getByRole('link', { name: 'Trade' }))
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('/trade')
  })

  it('ends with sign in and register while signed out', async () => {
    renderShell('/')
    const sheet = await openMenu()
    const account = within(sheet).getByRole('list', { name: 'Account' })
    expect(within(account).getAllByRole('button').map((b) => b.textContent)).toEqual(['Sign in', 'Register', 'Light theme'])
    const lists = within(sheet).getAllByRole('list')
    expect(lists[lists.length - 1]).toBe(account)
  })

  it('ends with the account entries for a signed-in admin', async () => {
    session = { data: { user: { name: 'Gavin', role: 'admin' } } }
    renderShell('/')
    const sheet = await openMenu()
    const account = within(sheet).getByRole('list', { name: 'Account' })
    expect(within(account).getAllByRole('button').map((b) => b.textContent)).toEqual(['Account', 'Settings', 'Admin', 'Light theme', 'Sign out'])
  })

  it('closes and opens the page when an account entry is tapped', async () => {
    session = { data: { user: { name: 'Gavin', role: 'user' } } }
    renderShell('/ships')
    const sheet = await openMenu()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Settings' }))
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('/settings')
  })

  it('signs out from the sheet', async () => {
    session = { data: { user: { name: 'Gavin', role: 'user' } } }
    renderShell('/ships')
    const sheet = await openMenu()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Sign out' }))
    expect(signOut).toHaveBeenCalledTimes(1)
  })
})
