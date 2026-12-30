import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import Insurance from './index'
import InsuranceSignedOut from './InsuranceSignedOut'

const api = vi.hoisted(() => ({ summary: null, loading: false, error: null, refetch: vi.fn() }))

vi.mock('../../hooks/useAPI', () => ({
  useAnalysis: () => ({
    data: api.loading || api.error ? null : { insurance_summary: api.summary },
    loading: api.loading,
    error: api.error,
    refetch: api.refetch,
  }),
  useStatus: () => ({ data: { features: { multiAccount: false } }, loading: false }),
  useRsiAccounts: () => ({ data: { accounts: [] }, error: null }),
}))

const ship = (name, over = {}) => ({
  ship_name: name, slug: name.toLowerCase().replace(/\s+/g, '-'), custom_name: null,
  pledge_name: `Standalone Ship - ${name}`, pledge_cost: '$60.00 USD', pledge_date: '2019-11-22',
  insurance_label: null, duration_months: null, is_lifetime: false, warbond: false,
  rsi_account_id: null, render: null, image_url: null, ...over,
})

let location
function Where() { location = useLocation(); return null }

const renderAt = (search = '') =>
  render(
    <MemoryRouter initialEntries={[`/insurance${search}`]}>
      <Insurance />
      <Where />
    </MemoryRouter>,
  )

beforeEach(() => {
  api.loading = false
  api.error = null
  api.refetch = vi.fn()
  api.summary = {
    lti_ships: [
      ship('Carrack', { is_lifetime: true, insurance_label: 'LTI', custom_name: 'Jean-Luc', pledge_cost: '$350.00 USD', pledge_date: 'December 15, 2015' }),
      ship('Arrow', { is_lifetime: true, insurance_label: 'LTI', warbond: true }),
    ],
    non_lti_ships: [
      ship('Hull D', { insurance_label: '120 Month Insurance', duration_months: 120, pledge_cost: '¤40,000 UEC' }),
      ship('Pisces', { insurance_label: '6 Month Insurance', duration_months: 6, pledge_cost: '$0.00 USD' }),
    ],
    unknown_ships: [ship('Cutlass Black', { slug: null, pledge_cost: null, pledge_date: null })],
  }
})

const section = (name) => screen.getByRole('region', { name: new RegExp(name) })
const rowNames = (name) => within(section(name)).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)

describe('Insurance', () => {
  it('says at a glance how much of the fleet has lifetime insurance', () => {
    renderAt()
    expect(screen.getByRole('heading', { level: 1, name: 'Insurance' })).toBeInTheDocument()
    expect(screen.getByText('2 of 5 ships have lifetime insurance.')).toBeInTheDocument()
  })

  it('groups ships: lifetime by name, limited shortest cover first, unknown last', () => {
    renderAt()
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titles).toEqual(['Lifetime insurance (2)', 'Limited insurance (2)', 'Insurance not known (1)'])
    expect(rowNames('Lifetime')).toEqual(['Arrow', 'Carrack'])
    expect(rowNames('Limited')).toEqual(['Pisces', 'Hull D'])
  })

  it('shows each ship’s cover, cost, date and warbond in words', () => {
    renderAt()
    const carrack = screen.getByRole('heading', { level: 3, name: 'Carrack' }).closest('li')
    expect(within(carrack).getByText('Lifetime')).toBeInTheDocument()
    expect(within(carrack).getByText('Named “Jean-Luc”')).toBeInTheDocument()
    expect(within(carrack).getByText('$350')).toBeInTheDocument()
    expect(within(carrack).getByText('Pledged 15 Dec 2015')).toBeInTheDocument()
    const arrow = screen.getByRole('heading', { level: 3, name: 'Arrow' }).closest('li')
    expect(within(arrow).getByText('Warbond')).toBeInTheDocument()
    const hull = screen.getByRole('heading', { level: 3, name: 'Hull D' }).closest('li')
    expect(within(hull).getByText('120 months')).toBeInTheDocument()
    expect(within(hull).getByText('Paid in UEC')).toBeInTheDocument()
    const pisces = screen.getByRole('heading', { level: 3, name: 'Pisces' }).closest('li')
    expect(within(pisces).getByText('Gift')).toBeInTheDocument()
  })

  it('lines rows up: cover, cost and pledge date sit in fixed columns, a missing one saying so', () => {
    renderAt()
    const columns = (name) => [...screen.getByRole('heading', { level: 3, name }).closest('li').querySelectorAll('[data-column]')]
    const carrack = columns('Carrack')
    expect(carrack.map((c) => c.dataset.column)).toEqual(['cover', 'cost', 'date'])
    for (const c of carrack) {
      expect(c.className).toMatch(/(^|\s)sm:w-\S+(\s|$)/)
      expect(c.className).toMatch(/(^|\s)sm:text-right(\s|$)/)
    }
    // The warbond tag sits by the name, not in a column, so it moves nothing.
    const arrow = screen.getByRole('heading', { level: 3, name: 'Arrow' }).closest('li')
    expect(within(arrow).getByText('Warbond').closest('[data-column]')).toBeNull()
    const cutlass = columns('Cutlass Black')
    expect(cutlass.map((c) => c.textContent)).toEqual(['Not known', 'Cost not known', 'Pledge date not known'])
  })

  it('links a ship to its page, and leaves a ship with no page unlinked', () => {
    renderAt()
    expect(screen.getByRole('link', { name: 'Carrack' })).toHaveAttribute('href', '/ships/carrack')
    expect(screen.queryByRole('link', { name: 'Cutlass Black' })).toBeNull()
    expect(screen.getByRole('heading', { level: 3, name: 'Cutlass Black' })).toBeInTheDocument()
  })

  it('never prints undefined, null or NaN', () => {
    renderAt()
    expect(document.body.textContent).not.toMatch(/undefined|NaN|null/)
  })

  it('filters by insurance kind with Pills kept in the old lti param', () => {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: /Limited/ }))
    expect(location.search).toBe('?lti=nonlti')
    expect(screen.queryByRole('region', { name: /Lifetime/ })).toBeNull()
    expect(rowNames('Limited')).toEqual(['Pisces', 'Hull D'])
  })

  it('opens old links: ?lti=lti and ?warbond=warbond', () => {
    renderAt('?lti=lti&warbond=warbond')
    expect(screen.getByRole('button', { name: /Lifetime/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Arrow'])
  })

  it('searches ship, custom name and pledge in ?q', () => {
    renderAt()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search your insured ships' }), { target: { value: 'jean' } })
    expect(location.search).toBe('?q=jean')
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Carrack'])
    expect(screen.getByText('1 of 5 ships')).toBeInTheDocument()
  })

  it('says when nothing matches and clears the filters', () => {
    renderAt('?q=idris')
    expect(screen.getByText('Nothing matches')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(location.search).toBe('')
  })

  it('explains the unknown group and points to sync', () => {
    renderAt()
    expect(within(section('not known')).getByRole('link', { name: 'Sync your hangar' })).toHaveAttribute('href', '/sync-import')
  })

  it('shows an empty hangar with a way to sync', () => {
    api.summary = { lti_ships: [], non_lti_ships: [], unknown_ships: [] }
    renderAt()
    expect(screen.getByText('No ships to show yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sync your hangar' })).toHaveAttribute('href', '/sync-import')
  })

  it('is not drawn in the old navy frame', async () => {
    const { PageFrame } = await import('../../shell/AppShell')
    render(<MemoryRouter initialEntries={['/insurance']}><PageFrame><p>Insurance frame</p></PageFrame></MemoryRouter>)
    expect(screen.getByText('Insurance frame').closest('.legacy-page')).toBeNull()
  })

  it('shows an error with a retry', () => {
    api.error = 'boom'
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(api.refetch).toHaveBeenCalled()
    err.mockRestore()
  })
})

describe('InsuranceSignedOut', () => {
  it('explains the page and offers sign in, with no empty panels', () => {
    render(<MemoryRouter><InsuranceSignedOut /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1, name: 'Insurance' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/register')
    expect(screen.queryByRole('region')).toBeNull()
  })
})
