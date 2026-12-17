import { render, screen, within, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import AppShell from './AppShell'
import { SEARCH_DELAY_MS } from './SiteSearch'

// UX overhaul plan 14: search in the top bar. The search API is mocked: each
// query the shell asks for is recorded, and the answer comes from `respond`.

let session = { data: null }
const status = { data: { features: {} } }
vi.mock('../lib/auth-client', () => ({
  useSession: () => session,
  signOut: () => Promise.resolve(),
}))

const asked = []
const refetch = vi.fn()
let respond = () => ({ data: null, loading: false, error: null })
vi.mock('../hooks/useAPI', () => ({
  useStatus: () => status,
  useSiteSearch: (q) => {
    asked.push(q)
    return { refetch, ...(q.trim().length >= 2 ? respond(q) : { data: null, loading: false, error: null }) }
  },
}))

const RESULTS = {
  ships: [
    { kind: 'ship', name: 'Anvil Arrow', subtitle: 'Anvil Aerospace', href: '/ships/anvl-arrow', render: { hash: 'shiphash' } },
    { kind: 'ship', name: 'Anvil Arrow Ghost', subtitle: 'Anvil Aerospace', href: '/ships/anvl-arrow-ghost', render: null },
  ],
  items: [
    { kind: 'item', name: 'Arrowhead Sniper Rifle', subtitle: 'Weapon by Klaus & Werner', href: '/loot/abc/detail', render: { hash: 'itemhash' } },
  ],
  locations: [],
  missions: [
    { kind: 'mission', name: 'Arrow Down', subtitle: 'Bounty hunter', href: '/missions?q=Arrow%20Down', render: null },
  ],
}
const EMPTY = { ships: [], items: [], locations: [], missions: [] }

function Where() {
  const { pathname, search } = useLocation()
  return <p data-testid="where">{pathname + search}</p>
}

function renderShell(path = '/ships') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppShell><Where /></AppShell>
    </MemoryRouter>,
  )
}

// The search box in the top bar, from lg up.
const box = () => screen.getByRole('combobox', { name: 'Search SC Bridge' })
const where = () => screen.getByTestId('where').textContent

async function typeAndWait(text, field = box()) {
  await userEvent.type(field, text)
  await waitFor(() => expect(asked.at(-1)).toBe(field.value))
}

beforeEach(() => {
  session = { data: null }
  asked.length = 0
  refetch.mockClear()
  respond = () => ({ data: RESULTS, loading: false, error: null })
})

describe('search box in the top bar', () => {
  it('asks nothing for fewer than two characters', async () => {
    renderShell()
    await userEvent.type(box(), 'a')
    await act(() => new Promise((r) => setTimeout(r, SEARCH_DELAY_MS + 50)))
    expect(asked.every((q) => q.trim().length < 2)).toBe(true)
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('waits until the player pauses typing', async () => {
    renderShell()
    await typeAndWait('arrow')
    // Typed in one go: the in-between "ar", "arr", "arro" are never asked for.
    expect(asked.filter((q) => q.length >= 2 && q !== 'arrow')).toEqual([])
  })

  it('shows results grouped by kind, with a picture and one line each', async () => {
    renderShell()
    await typeAndWait('arrow')
    const list = screen.getByRole('listbox', { name: 'Search results' })
    const groups = within(list).getAllByRole('group')
    // Kinds with no results are left out.
    expect(groups.map((g) => g.getAttribute('aria-label'))).toEqual(['Ships', 'Items', 'Missions'])

    const ship = within(groups[0]).getAllByRole('option')[0]
    expect(ship).toHaveTextContent('Anvil Arrow')
    expect(ship).toHaveTextContent('Anvil Aerospace')
    expect(ship.querySelector('img')).toHaveAttribute('src', 'https://renders.scbridge.app/shiphash/512.webp')
    // No render: an icon stands in, never a broken image or "undefined".
    const ghost = within(groups[0]).getAllByRole('option')[1]
    expect(ghost.querySelector('img')).toBeNull()
    expect(ghost.querySelector('svg')).not.toBeNull()
    expect(list).not.toHaveTextContent('undefined')
  })

  it('opens the first result on Enter', async () => {
    renderShell()
    await typeAndWait('arrow')
    await userEvent.keyboard('{Enter}')
    expect(where()).toBe('/ships/anvl-arrow')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(box()).toHaveValue('')
  })

  it('moves through results with the arrow keys', async () => {
    renderShell()
    await typeAndWait('arrow')
    const options = screen.getAllByRole('option')
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    expect(box()).toHaveAttribute('aria-activedescendant', options[2].id)
    expect(options[2]).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{ArrowUp}')
    expect(options[1]).toHaveAttribute('aria-selected', 'true')
    // Stops at the ends rather than wrapping.
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}')
    expect(options[3]).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{Enter}')
    expect(where()).toBe('/missions?q=Arrow%20Down')
  })

  it('closes the panel on Escape, and a second Escape clears the box', async () => {
    renderShell()
    await typeAndWait('arrow')
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(box()).toHaveValue('arrow')
    expect(box()).toHaveAttribute('aria-expanded', 'false')
    await userEvent.keyboard('{Escape}')
    expect(box()).toHaveValue('')
  })

  it('opens a result clicked with the mouse', async () => {
    renderShell()
    await typeAndWait('arrow')
    await userEvent.click(screen.getByRole('option', { name: /Arrowhead Sniper Rifle/ }))
    expect(where()).toBe('/loot/abc/detail')
  })

  it('says when nothing matches and links to each list page', async () => {
    respond = () => ({ data: EMPTY, loading: false, error: null })
    renderShell()
    await typeAndWait('zzqq')
    const panel = screen.getByTestId('search-panel')
    expect(panel).toHaveTextContent('Nothing matches “zzqq”')
    expect(within(panel).getByRole('link', { name: 'Ship Database' })).toHaveAttribute('href', '/ships')
    expect(within(panel).getByRole('link', { name: 'Item Finder' })).toHaveAttribute('href', '/loot')
    expect(within(panel).getByRole('link', { name: 'Locations' })).toHaveAttribute('href', '/poi')
    expect(within(panel).getByRole('link', { name: 'Missions' })).toHaveAttribute('href', '/missions')
  })

  it('says search is unavailable when the request fails, and the shell keeps working', async () => {
    respond = () => ({ data: null, loading: false, error: 'Internal Server Error' })
    renderShell()
    await typeAndWait('arrow')
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Search is unavailable')
    expect(alert).not.toHaveTextContent('Internal Server Error')
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalled()
    // The rest of the shell is untouched.
    await userEvent.click(screen.getByRole('link', { name: 'Gear' }))
    expect(where()).toBe('/loot')
  })

  it('says it is searching while the first answer is on its way', async () => {
    respond = () => ({ data: null, loading: true, error: null })
    renderShell()
    await typeAndWait('arrow')
    expect(screen.getByTestId('search-panel')).toHaveTextContent('Searching')
  })
})

describe('search below the lg breakpoint', () => {
  it('opens a full-screen search from the phone search button', async () => {
    renderShell()
    const phone = screen.getByRole('button', { name: 'Menu' }).closest('[data-shell="phone-only"]')
    await userEvent.click(within(phone).getByRole('button', { name: 'Search' }))
    const dialog = screen.getByRole('dialog', { name: 'Search' })
    const field = within(dialog).getByRole('combobox', { name: 'Search SC Bridge' })
    expect(field).toHaveFocus()
    // Full screen on phones.
    expect(dialog.className.split(/\s+/)).toEqual(expect.arrayContaining(['inset-0']))

    await typeAndWait('arrow', field)
    expect(within(dialog).getAllByRole('option')).toHaveLength(4)
    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(where()).toBe('/ships/anvl-arrow-ghost')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens and closes the search sheet without a React warning', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderShell()
    const phone = screen.getByRole('button', { name: 'Menu' }).closest('[data-shell="phone-only"]')
    await userEvent.click(within(phone).getByRole('button', { name: 'Search' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(errors).not.toHaveBeenCalled()
    errors.mockRestore()
  })

  it('shows the button below lg and the box from lg up', () => {
    renderShell()
    const desktop = screen.getByRole('button', { name: /Account menu/ }).closest('[data-shell="desktop-only"]')
    const button = within(desktop).getByRole('button', { name: 'Search' })
    expect(button.className.split(/\s+/)).toContain('lg:hidden')
    expect(box().closest('[data-search="inline"]').className.split(/\s+/)).toEqual(expect.arrayContaining(['hidden', 'lg:block']))
  })
})
