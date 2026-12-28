import { render, screen, within, fireEvent, act } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { SEARCH_DELAY_MS } from '../../shell/SiteSearch'

// UX overhaul plan 56: About, Changelog, Privacy, Terms, Code signing and the
// not-found page on the Showroom kit.

const api = vi.hoisted(() => ({
  status: { data: { features: {} } },
  changelog: { data: null, loading: false, error: null, refetch: vi.fn() },
  search: () => ({ data: null, loading: false, error: null }),
}))

vi.mock('../../hooks/useAPI', () => ({
  useStatus: () => api.status,
  useChangelog: () => api.changelog,
  useSiteSearch: (q) => ({ refetch: vi.fn(), ...(q.trim().length >= 2 ? api.search(q) : { data: null, loading: false, error: null }) }),
}))

import About from './About'
import Changelog from './Changelog'
import Privacy from './Privacy'
import Terms from './Terms'
import CodeSigning from './CodeSigning'
import NotFound from './NotFound'
import LegacyPage from '../../shell/LegacyPage'
import { changelogDate, showableEntries, groupHeading } from './siteFacts'

function Where() {
  const { pathname } = useLocation()
  return <p data-testid="where">{pathname}</p>
}

function show(ui, path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <LegacyPage>
        <Routes>
          <Route path="*" element={ui} />
        </Routes>
        <Where />
      </LegacyPage>
    </MemoryRouter>,
  )
}

const ENTRIES = [
  { id: 3, entry_date: '2026-06-06', title: 'Ship bomb stats', description: 'Bombs show their damage.', category: 'feature', version: null },
  { id: 2, entry_date: '2026-06-05', title: 'Faction panel scrolls', description: null, category: 'fix', version: '1.2.0' },
  { id: 1, entry_date: '2026-06-05', title: 'Rock calculator links', description: 'Shareable.', category: 'improvement', version: null },
]

beforeEach(() => {
  api.status = { data: { features: {} } }
  api.changelog = { data: ENTRIES, loading: false, error: null, refetch: vi.fn() }
  api.search = () => ({ data: null, loading: false, error: null })
})

describe('siteFacts', () => {
  it('reads a changelog date as a calendar date', () => {
    expect(changelogDate('2026-06-06')).toBe('6 June 2026')
    expect(changelogDate('2026-12-31')).toBe('31 December 2026')
    expect(changelogDate('2026-13-01')).toBeNull()
    expect(changelogDate('June')).toBeNull()
    expect(changelogDate(undefined)).toBeNull()
  })

  it('never shows a raw date it cannot read', () => {
    expect(groupHeading({ date: '2026-06-05' })).toBe('5 June 2026')
    expect(groupHeading({ date: null })).toBe('Undated')
  })

  it('leaves out and logs an entry without a title', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(showableEntries([{ id: 1, title: 'A' }, { id: 2, title: '' }, null])).toEqual([{ id: 1, title: 'A' }])
    expect(warn).toHaveBeenCalledTimes(2)
    expect(showableEntries(null)).toEqual([])
    warn.mockRestore()
  })
})

describe('the footer pages', () => {
  it('give each page one heading and the Showroom frame', () => {
    for (const [Page, path, title] of [[About, '/about', 'About SC Bridge'], [Changelog, '/changelog', 'Changelog'], [Privacy, '/privacy', 'Privacy policy'], [Terms, '/terms', 'Terms of service'], [CodeSigning, '/code-signing', 'Code signing policy']]) {
      const { unmount } = show(<Page />, path)
      expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual([title])
      expect(screen.getByRole('heading', { level: 1 }).closest('.legacy-page')).toBeNull()
      expect(document.title).toBe(`${title} · SC Bridge`)
      unmount()
    }
  })

  it('sets running text at 16 px in a column under 80 characters', () => {
    show(<Privacy />, '/privacy')
    const column = screen.getByText(/Your data is used solely/).closest('[class*="max-w-[55ch]"]')
    expect(column).not.toBeNull()
    expect(column.className.split(/\s+/)).toContain('text-base')
  })

  it('keeps every section of the privacy policy and links to the terms', () => {
    show(<Privacy />, '/privacy')
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      '1. What we collect', '2. How we use your data', '3. Third parties', '4. Data retention',
      '5. Your rights (GDPR)', '6. Cookies', '7. Contact',
    ])
    expect(screen.getByText('OAuth providers').parentElement.textContent).toBe('OAuth providers (Google, GitHub, Discord, Twitch) — authentication only; we receive your basic profile info')
    expect(screen.getByRole('link', { name: 'support@scbridge.app' })).toHaveAttribute('href', 'mailto:support@scbridge.app')
    expect(screen.getByRole('link', { name: 'Terms of service' })).toHaveAttribute('href', '/terms')
  })

  it('keeps all ten terms and links to the privacy policy', () => {
    show(<Terms />, '/terms')
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(10)
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', '/privacy')
  })

  it('shows the code signing team as a table and opens other sites in a new tab', () => {
    show(<CodeSigning />, '/code-signing')
    const table = screen.getByRole('table', { name: 'Team and roles' })
    expect(within(table).getByText('Author, Reviewer, Approver')).toBeInTheDocument()
    const releases = screen.getByRole('link', { name: /Download signed releases/ })
    expect(releases).toHaveAttribute('href', 'https://github.com/SC-Bridge/sc-companion/releases')
    expect(releases).toHaveAttribute('target', '_blank')
    expect(releases).toHaveAttribute('rel', 'noopener noreferrer')
    expect(releases.textContent).toContain('(opens in a new tab)')
  })

  it('keeps the team, the companions and the Ko-fi link on About', () => {
    show(<About />, '/about')
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Vengeance', 'Mr_Xul', 'Mallachi', 'Nova', 'Blaze'])
    expect(screen.getByText('Chief Security Officer')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Support on Ko-fi/ })).toHaveAttribute('href', 'https://ko-fi.com/scbridge')
  })
})

describe('Changelog', () => {
  it('groups changes by day, newest first, with the kind in words', () => {
    show(<Changelog />, '/changelog')
    const days = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(days).toEqual(['6 June 2026', '5 June 2026Version 1.2.0'])
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Ship bomb stats', 'Faction panel scrolls', 'Rock calculator links'])
    expect(screen.getByText('New')).toBeInTheDocument()
    expect(screen.getByText('Fixed')).toBeInTheDocument()
    expect(screen.getByText('Improved')).toBeInTheDocument()
    expect(screen.getByText('Bombs show their damage.')).toBeInTheDocument()
  })

  it('says so when there are no changes', () => {
    api.changelog = { ...api.changelog, data: [] }
    show(<Changelog />, '/changelog')
    expect(screen.getByRole('heading', { name: 'No changes listed yet' })).toBeInTheDocument()
  })

  it('shows a loading state while the list loads', () => {
    api.changelog = { ...api.changelog, data: null, loading: true }
    show(<Changelog />, '/changelog')
    expect(screen.getByRole('status')).toHaveTextContent('Loading the changelog')
  })

  it('offers a retry when the list fails, never the raw error', () => {
    api.changelog = { ...api.changelog, data: null, error: 'HTTP 500: boom' }
    show(<Changelog />, '/changelog')
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Unable to load the changelog')
    expect(alert).not.toHaveTextContent('boom')
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(api.changelog.refetch).toHaveBeenCalled()
  })
})

describe('NotFound', () => {
  it('uses the Showroom frame and names the address asked for', () => {
    show(<NotFound />, '/no-such-page')
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' }).closest('.legacy-page')).toBeNull()
    expect(screen.getByText(/You asked for/).querySelector('[data-code]')).toHaveTextContent('/no-such-page')
  })

  it('offers the five areas, each with its pages', () => {
    show(<NotFound />, '/nope')
    const list = screen.getByRole('list', { name: 'Areas of SC Bridge' })
    const links = within(list).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/ships', '/loot', '/poi', '/', '/orgs'])
    expect(links[0]).toHaveTextContent('Ship Database, Paints, Components')
    expect(links[1]).not.toHaveTextContent('FPS loadout')
  })

  it('lists a flagged page only while its flag is on', () => {
    api.status = { data: { features: { fpsLoadout: true } } }
    show(<NotFound />, '/nope')
    const gear = within(screen.getByRole('list', { name: 'Areas of SC Bridge' })).getAllByRole('link')[1]
    expect(gear).toHaveTextContent('Item Finder, Crafting, FPS loadout, NPC loadouts')
  })

  it('searches the site from the page and opens the first result on Enter', async () => {
    vi.useFakeTimers()
    try {
      api.search = () => ({ data: { ships: [{ name: 'Anvil Arrow', href: '/ships/anvl-arrow' }], items: [], locations: [], missions: [] }, loading: false, error: null })
      show(<NotFound />, '/nope')
      const box = screen.getByRole('combobox', { name: 'Search SC Bridge' })
      expect(box.closest('[data-search="page"]').className).not.toMatch(/\bhidden\b/)
      fireEvent.focus(box)
      fireEvent.change(box, { target: { value: 'arrow' } })
      act(() => { vi.advanceTimersByTime(SEARCH_DELAY_MS) })
      expect(screen.getByRole('option', { name: /Anvil Arrow/ })).toBeInTheDocument()
      fireEvent.keyDown(box, { key: 'Enter' })
      expect(screen.getByTestId('where').textContent).toBe('/ships/anvl-arrow')
    } finally {
      vi.useRealTimers()
    }
  })
})
