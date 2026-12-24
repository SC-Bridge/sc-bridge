import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import Hangar from './index'
import HangarSignedOut from './HangarSignedOut'
import { setValueMode } from '../../hooks/useValueMode'

const api = vi.hoisted(() => ({
  items: [], accounts: [], multiAccount: true, loading: false, error: null, refetch: vi.fn(),
}))

vi.mock('../../hooks/useAPI', () => ({
  useHangar: () => ({
    data: api.loading || api.error ? null : { items: api.items, counts: {}, total: api.items.length },
    loading: api.loading,
    error: api.error,
    refetch: api.refetch,
  }),
  useStatus: () => ({ data: { features: { multiAccount: api.multiAccount } } }),
  useRsiAccounts: () => ({ data: { accounts: api.accounts } }),
}))
vi.mock('../../components/SyncStalenessBanner', () => ({ default: () => null }))

const item = (id, acct, kind, pledgeId, cents, extra = {}) => ({
  id,
  title: `Item ${id}`,
  kind,
  rsi_account_id: acct,
  pledge_id: pledgeId,
  pledge_name: `Package - Pledge ${pledgeId}`,
  pledge_is_reclaimable: 1,
  pledge_value_cents: cents,
  pledge_currency: 'USD',
  pledge_date_parsed: '2024-03-12',
  ...extra,
})

const MAIN = { id: 1, label: 'Main', color: '#22d3ee', is_primary: 1 }
const ALT = { id: 2, label: 'Alt', color: '#f97316', is_primary: 0 }

let location
function Where() { location = useLocation(); return null }

// jsdom does not open <details> on a click; open it as the browser would.
function openPledge(name) {
  const details = screen.getByText(name).closest('details')
  details.open = true
  fireEvent(details, new Event('toggle'))
}

const renderAt = (search = '') =>
  render(
    <MemoryRouter initialEntries={[`/hangar${search}`]}>
      <Hangar />
      <Where />
    </MemoryRouter>,
  )

beforeEach(() => {
  localStorage.clear()
  setValueMode('pledge')
  api.multiAccount = true
  api.loading = false
  api.error = null
  api.refetch = vi.fn()
  // One account: the account filter is off and every item shows.
  api.accounts = [MAIN]
  api.items = [
    item(1, 1, 'Ship', 10, 10000),
    item(2, 2, 'Ship', 20, 20000, { title: 'Cutlass Black' }),
    item(3, 2, 'Skin', 20, 20000, { title: 'Cutlass pirate paint' }),
    item(4, 2, 'Skin', 22, 5000, { title: 'Avenger paint' }),
  ]
})

describe('Hangar pledges', () => {
  it('opens on the pledge list, each pledge naming how many items it holds', () => {
    renderAt()
    expect(screen.getByRole('heading', { level: 1, name: 'Hangar' })).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Your pledges' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
    expect(within(list).getByText('Pledge 20')).toBeInTheDocument()
    expect(within(list).getByText(/2 items/)).toBeInTheDocument()
  })

  it('opens a pledge to show what is in it', () => {
    renderAt()
    expect(screen.queryByText('Cutlass pirate paint')).toBeNull()
    openPledge('Pledge 20')
    expect(screen.getByText('Cutlass Black')).toBeInTheDocument()
    expect(screen.getByText('Cutlass pirate paint')).toBeInTheDocument()
    expect(screen.getByText('Pledged on 12 Mar 2024')).toBeInTheDocument()
  })

  it('search keeps the pledges with a matching item', () => {
    renderAt('?q=pirate')
    const list = screen.getByRole('list', { name: 'Your pledges' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByText('1 of 3 pledges')).toBeInTheDocument()
  })

  it('a kind keeps the pledges holding that kind', () => {
    renderAt('?kind=Skin')
    expect(within(screen.getByRole('list', { name: 'Your pledges' })).getAllByRole('listitem')).toHaveLength(2)
  })

  it('says when nothing matches and clears the filters, keeping the view', () => {
    renderAt('?q=polaris&view=items')
    expect(screen.getByText('Nothing matches')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(location.search).toBe('?view=items')
  })

  it('in melt mode a pledge says what it melts for, and when it gives up a ship', () => {
    setValueMode('melt')
    renderAt()
    expect(screen.getByText(/2 items, melts for \$200/)).toBeInTheDocument()
    openPledge('Pledge 20')
    expect(screen.getByText('Melting this pledge gives up a ship.')).toBeInTheDocument()
  })
})

describe('Hangar account filter', () => {
  beforeEach(() => { api.accounts = [MAIN, ALT] })

  it('header count, kind pills and melt summary use only the selected account', () => {
    renderAt('?accts=2')
    expect(screen.getByText(/3 items in 2 pledges/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^All\s*3$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Ship\s*1$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Paints\s*2$/ })).toBeInTheDocument()
    // account 2 melts 200 + 50 across 2 pledges; account 1's $100 is left out
    expect(screen.getByText('$250')).toBeInTheDocument()
    expect(screen.getByText(/across 2 of 2 pledges/)).toBeInTheDocument()
  })

  it('with a single account every item is counted', () => {
    api.accounts = [api.accounts[0]]
    api.items = [item(1, 1, 'Ship', 10, 10000), item(2, 1, 'Skin', 11, 500)]
    renderAt()
    expect(screen.getByText(/2 items in 2 pledges/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Ship\s*1$/ })).toBeInTheDocument()
  })
})

describe('Hangar items view', () => {
  it('opens for ?view=items and the old ?view=grid and ?view=list links', () => {
    for (const v of ['items', 'grid', 'list']) {
      const { unmount } = renderAt(`?view=${v}`)
      expect(within(screen.getByRole('list', { name: 'Your items' })).getAllByRole('listitem')).toHaveLength(4)
      unmount()
    }
  })

  it('choosing Items puts the view in the address', () => {
    renderAt()
    fireEvent.click(screen.getByRole('radio', { name: 'Items' }))
    expect(location.search).toBe('?view=items')
    expect(screen.getByRole('list', { name: 'Your items' })).toBeInTheDocument()
  })

  it('shows 60 items, then more on request', () => {
    api.items = Array.from({ length: 70 }, (_, i) => item(i + 1, 1, 'Skin', i + 1, 500))
    renderAt('?view=items')
    const list = () => screen.getByRole('list', { name: 'Your items' })
    expect(within(list()).getAllByRole('listitem')).toHaveLength(60)
    fireEvent.click(screen.getByRole('button', { name: 'Show 10 more' }))
    expect(within(list()).getAllByRole('listitem')).toHaveLength(70)
    expect(screen.queryByRole('button', { name: /Show \d+ more/ })).toBeNull()
  })

  it('in pledge mode an item that shares its pledge says the value is the whole pledge', () => {
    renderAt('?view=items')
    const list = within(screen.getByRole('list', { name: 'Your items' }))
    expect(list.getAllByText('Part of a $200 pledge')).toHaveLength(2)
    expect(list.getByText('$50')).toBeInTheDocument()
    expect(list.getByText('$100')).toBeInTheDocument()
  })

  it('in melt mode an item says what melting its pledge takes with it', () => {
    setValueMode('melt')
    api.items.push(item(5, 1, 'Skin', 30, 900, { pledge_is_reclaimable: 0 }))
    renderAt("?view=items")
    const list = within(screen.getByRole('list', { name: 'Your items' }))
    expect(list.getByText('$200, melts with a ship')).toBeInTheDocument()
    expect(list.getByText('$200, melts with 1 other item')).toBeInTheDocument()
    expect(list.getByText("Can't be melted")).toBeInTheDocument()
    expect(list.getByText('$50')).toBeInTheDocument()
  })
})

describe('Hangar states', () => {
  it('shows loading while the hangar loads', () => {
    api.loading = true
    renderAt()
    expect(screen.getByText('Loading your hangar')).toBeInTheDocument()
  })

  it('shows an error with a retry', () => {
    api.error = 'boom'
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderAt()
    expect(screen.getByText("Your hangar didn't load")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(api.refetch).toHaveBeenCalled()
    spy.mockRestore()
  })

  it('an empty hangar offers to sync', () => {
    api.items = []
    renderAt()
    expect(screen.getByText('Your hangar is empty')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sync your hangar' })).toHaveAttribute('href', '/sync-import')
  })
})

describe('Hangar signed out', () => {
  it('explains the page and offers sign in', () => {
    render(<MemoryRouter><HangarSignedOut /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1, name: 'Hangar' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/register')
  })
})

describe('Hangar page frame', () => {
  it('renders /hangar on the Showroom background, not the old navy one', async () => {
    const { default: LegacyPage } = await import('../../shell/LegacyPage')
    render(<MemoryRouter initialEntries={['/hangar']}><LegacyPage><p>Hangar frame</p></LegacyPage></MemoryRouter>)
    expect(screen.getByText('Hangar frame').closest('.legacy-page')).toBeNull()
  })
})
