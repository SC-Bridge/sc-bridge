import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AREAS, ROUTE_GROUPS, groupForPath, areaForPath, visiblePages } from './navigation'
import AppShell from './AppShell'
import LegacyPage from './LegacyPage'

// UX overhaul plan 11: the app shell at desktop width. Top bar with the five
// areas, an area bar with the chosen area's pages, the account menu, the
// footer, and LegacyPage for pages not yet rebuilt.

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

const read = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')

function renderShell(path, children = <p>Page body</p>) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppShell>{children}</AppShell>
    </MemoryRouter>,
  )
}

const areaNav = () => screen.getByRole('navigation', { name: 'Areas' })
const areaBar = () => screen.queryByRole('navigation', { name: /pages$/ })

beforeEach(() => {
  session = { data: null }
  status = { data: { features: {} } }
  signOut.mockClear()
})

describe('navigation map', () => {
  it('has the five areas in order', () => {
    expect(AREAS.map((a) => a.label)).toEqual(['Ships', 'Gear', 'The verse', 'My hangar', 'Orgs'])
  })

  it('puts every route in App.jsx in exactly one group', () => {
    const paths = [...read('src/App.jsx').matchAll(/<Route\s+path="([^"]+)"/g)]
      .map((m) => m[1])
      .filter((p) => p !== '*') // catch-all: not found
    expect(paths.length).toBeGreaterThan(50)
    const problems = paths.flatMap((p) => {
      const sample = p.replace(/:[A-Za-z]+/g, 'x').replace(/\/\*$/, '/x')
      const hits = ROUTE_GROUPS.filter((g) => g.matches(sample)).map((g) => g.id)
      return hits.length === 1 ? [] : [`${p}: ${hits.length ? hits.join(', ') : 'no group'}`]
    })
    expect(problems).toEqual([])
  })

  it('finds the area for detail and legacy routes', () => {
    expect(areaForPath('/ships/carrack')?.id).toBe('ships')
    expect(areaForPath('/loadout/carrack')?.id).toBe('ships')
    expect(areaForPath('/salvageable')?.id).toBe('ships')
    expect(areaForPath('/loot/abc/detail')?.id).toBe('gear')
    expect(areaForPath('/contracts')?.id).toBe('verse')
    expect(areaForPath('/')?.id).toBe('hangar')
    expect(areaForPath('/hangar-cleanup')?.id).toBe('hangar')
    expect(areaForPath('/analysis/history')?.id).toBe('hangar')
    expect(areaForPath('/orgs/abc/settings')?.id).toBe('orgs')
    expect(areaForPath('/settings')).toBeNull()
    expect(groupForPath('/settings')?.id).toBe('account')
  })

  it('does not treat a longer route name as a child', () => {
    // /hangar must not claim /hangar-cleanup's page.
    const hangar = AREAS.find((a) => a.id === 'hangar')
    const pages = visiblePages(hangar, { hangarCleanup: true })
    const current = pages.filter((p) => p.matches('/hangar-cleanup'))
    expect(current.map((p) => p.label)).toEqual(['Hangar cleanup'])
  })
})

describe('top bar', () => {
  it('shows the five areas and marks the one holding the current route', () => {
    renderShell('/ships/carrack')
    const nav = areaNav()
    for (const label of ['Ships', 'Gear', 'The verse', 'My hangar', 'Orgs']) {
      expect(within(nav).getByRole('link', { name: label })).toBeInTheDocument()
    }
    expect(within(nav).getByRole('link', { name: 'Ships' })).toHaveAttribute('aria-current', 'true')
    expect(within(nav).getByRole('link', { name: 'Gear' })).not.toHaveAttribute('aria-current')
  })

  it('links each area to its landing page', () => {
    renderShell('/')
    const nav = areaNav()
    expect(within(nav).getByRole('link', { name: 'Ships' })).toHaveAttribute('href', '/ships')
    expect(within(nav).getByRole('link', { name: 'Gear' })).toHaveAttribute('href', '/loot')
    expect(within(nav).getByRole('link', { name: 'The verse' })).toHaveAttribute('href', '/poi')
    expect(within(nav).getByRole('link', { name: 'My hangar' })).toHaveAttribute('href', '/')
    expect(within(nav).getByRole('link', { name: 'Orgs' })).toHaveAttribute('href', '/orgs')
  })

  it('has the search box', () => {
    renderShell('/')
    expect(screen.getByRole('combobox', { name: 'Search SC Bridge' })).toBeInTheDocument()
  })

  it('renders the page inside the shell', () => {
    renderShell('/ships')
    expect(screen.getByRole('main')).toHaveTextContent('Page body')
  })
})

describe('area bar', () => {
  it("lists the current area's pages and marks the current one", () => {
    renderShell('/paints')
    const bar = areaBar()
    expect(bar).toHaveAccessibleName('Ships pages')
    expect(within(bar).getAllByRole('link').map((a) => a.textContent)).toEqual(['Ship Database', 'Paints', 'Components'])
    expect(within(bar).getByRole('link', { name: 'Paints' })).toHaveAttribute('aria-current', 'page')
    expect(within(bar).getByRole('link', { name: 'Ship Database' })).not.toHaveAttribute('aria-current')
  })

  it('marks the list page when a detail page is open', () => {
    renderShell('/missions/some-mission')
    expect(within(areaBar()).getByRole('link', { name: 'Missions' })).toHaveAttribute('aria-current', 'page')
  })

  it('opens Components on its first tab', () => {
    renderShell('/components/shields')
    const link = within(areaBar()).getByRole('link', { name: 'Components' })
    expect(link).toHaveAttribute('href', '/components/weapons')
    expect(link).toHaveAttribute('aria-current', 'page')
  })

  it('lists The verse pages in the agreed order', () => {
    renderShell('/poi')
    expect(within(areaBar()).getAllByRole('link').map((a) => a.textContent)).toEqual(
      ['Locations', 'Missions', 'Shops', 'Trade', 'Mining', 'Careers and roles', 'Law system'],
    )
  })

  it('marks Insights for the AI analysis routes', () => {
    renderShell('/analysis/history')
    expect(within(areaBar()).getByRole('link', { name: 'Insights' })).toHaveAttribute('aria-current', 'page')
  })

  it('hides flagged pages while their flag is off', () => {
    const { unmount } = renderShell('/fleet')
    expect(within(areaBar()).queryByRole('link', { name: 'Hangar cleanup' })).not.toBeInTheDocument()
    unmount()
    renderShell('/loot')
    expect(within(areaBar()).queryByRole('link', { name: 'FPS loadout' })).not.toBeInTheDocument()
  })

  it('shows Hangar cleanup and FPS loadout when their flags are on', () => {
    status = { data: { features: { hangarCleanup: true, fpsLoadout: true } } }
    const { unmount } = renderShell('/fleet')
    expect(within(areaBar()).getByRole('link', { name: 'Hangar cleanup' })).toBeInTheDocument()
    unmount()
    renderShell('/loot')
    expect(within(areaBar()).getByRole('link', { name: 'FPS loadout' })).toBeInTheDocument()
  })

  it('is not shown on a page outside the five areas', () => {
    session = { data: { user: { name: 'Gavin', role: 'user' } } }
    renderShell('/settings')
    expect(areaBar()).not.toBeInTheDocument()
    within(areaNav()).getAllByRole('link').forEach((a) => expect(a).not.toHaveAttribute('aria-current'))
  })
})

describe('account menu', () => {
  async function openMenu() {
    await userEvent.click(screen.getByRole('button', { name: /account menu/i }))
    return screen.getAllByRole('menuitem').map((i) => i.textContent)
  }

  it('offers sign in and register while signed out', async () => {
    renderShell('/')
    expect(await openMenu()).toEqual(['Sign in', 'Register'])
  })

  it('holds Account, Settings and sign out for a signed-in player', async () => {
    session = { data: { user: { name: 'Gavin', role: 'user' } } }
    renderShell('/')
    expect(await openMenu()).toEqual(['Account', 'Settings', 'Sign out'])
  })

  it('adds Admin for admins and Users for super admins', async () => {
    session = { data: { user: { name: 'Gavin', role: 'admin' } } }
    const { unmount } = renderShell('/')
    expect(await openMenu()).toEqual(['Account', 'Settings', 'Admin', 'Sign out'])
    await userEvent.keyboard('{Escape}')
    unmount()
    session = { data: { user: { name: 'Gavin', role: 'super_admin' } } }
    renderShell('/')
    expect(await openMenu()).toEqual(['Account', 'Settings', 'Admin', 'Users', 'Sign out'])
  })

  it('signs out from the menu', async () => {
    session = { data: { user: { name: 'Gavin', role: 'user' } } }
    renderShell('/')
    await openMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }))
    expect(signOut).toHaveBeenCalledTimes(1)
  })
})

describe('footer', () => {
  it('links About, Changelog, Privacy, Terms and Code signing', () => {
    renderShell('/')
    const footer = screen.getByRole('contentinfo')
    for (const [name, href] of [['About', '/about'], ['Changelog', '/changelog'], ['Privacy', '/privacy'], ['Terms', '/terms'], ['Code signing', '/code-signing']]) {
      expect(within(footer).getByRole('link', { name })).toHaveAttribute('href', href)
    }
  })
})

describe('old pages', () => {
  it("gives an old page today's background and width", () => {
    render(<MemoryRouter initialEntries={['/ships']}><LegacyPage><p>Old</p></LegacyPage></MemoryRouter>)
    // The navy spans the whole page; the old width sits inside it.
    const width = screen.getByText('Old').parentElement
    expect(width.className).toMatch(/(^|\s)max-w-7xl(\s|$)/)
    expect(width.parentElement.className).toMatch(/(^|\s)legacy-page(\s|$)/)
  })

  it('keeps the full-width pages full width', () => {
    const { unmount } = render(<MemoryRouter initialEntries={['/fps-loadout']}><LegacyPage><p>Old</p></LegacyPage></MemoryRouter>)
    expect(screen.getByText('Old').parentElement.className).not.toMatch(/max-w-7xl/)
    unmount()
    render(<MemoryRouter initialEntries={['/components/shields']}><LegacyPage><p>Old</p></LegacyPage></MemoryRouter>)
    expect(screen.getByText('Old').parentElement.className).not.toMatch(/max-w-7xl/)
  })

  it('restores the old navy gradient for legacy pages', () => {
    expect(read('src/index.css')).toMatch(/\.legacy-page\s*\{[^}]*linear-gradient\(180deg, #09131f 0%, #0d1b2a 40%, #0f1e30 100%\)/)
  })

  it('no longer renders the sidebar or its collapsed preference', () => {
    const app = read('src/App.jsx')
    expect(app).not.toMatch(/Sidebar|sidebarCollapsed|sidebar-collapsed/)
  })
})
