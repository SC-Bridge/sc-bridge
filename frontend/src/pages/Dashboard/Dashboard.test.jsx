import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Dashboard from './index'
import { fleetTiles, sizeShares, roleShares, overviewNumbers } from './hangarOverview'

const api = vi.hoisted(() => ({ session: null, analysis: null, analysisError: null, refetch: null, multiAccount: false }))

vi.mock('../../lib/auth-client', () => ({
  useSession: () => ({ data: api.session, isPending: false }),
}))
vi.mock('../../hooks/useAPI', () => ({
  useStatus: () => ({ data: { ships: 345, features: { multiAccount: api.multiAccount } }, loading: false, error: null }),
  useRsiAccounts: () => ({ data: { accounts: [] }, error: null }),
  useAnalysis: () => ({ data: api.analysis, loading: false, error: api.analysisError, refetch: api.refetch }),
  usePreferences: () => ({ data: null }),
  setPreferences: vi.fn(),
}))

const ship = (name, slug, size, extra = {}) => ({
  fleet_id: Math.random(),
  name,
  slug,
  maker: 'Aegis Dynamics',
  size,
  custom_name: null,
  rsi_account_id: 1,
  render: { hash: `h-${slug}` },
  image_url: null,
  ...extra,
})

const analysis = (over = {}) => ({
  overview: {
    total_vehicles: 4, flight_ready: 3, in_concept: 1, total_cargo: 696.4, total_pledge_value: 1200.5,
    total_melt_value: 900, min_crew: 6, max_crew: 11, lti_count: 2, non_lti_count: 2,
  },
  size_distribution: { small: 2, capital: 1, large: 1 },
  role_categories: { Combat: ['Sabre', 'Gladius'], Transport: ['A'], Transporter: ['B'], Capital: ['Idris-P'] },
  ships: [
    ship('Aegis Sabre', 'sabre', 'small'),
    ship('Aegis Sabre', 'sabre', 'small'),
    ship('Aegis Idris-P', 'idris-p', 'capital', { custom_name: 'James Holden' }),
    ship('Anvil Carrack', 'carrack', 'large', { maker: 'Anvil Aerospace' }),
  ],
  ...over,
})

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <Dashboard />
    </MemoryRouter>,
  )

beforeEach(() => {
  localStorage.clear()
  api.session = { user: { id: 'u1' } }
  api.analysis = analysis()
  api.analysisError = null
  api.refetch = vi.fn()
  api.multiAccount = false
})

describe('hangar overview rules', () => {
  it('folds repeated ships into one tile, biggest first, and links each to its ship page', () => {
    const tiles = fleetTiles(analysis().ships)
    expect(tiles.map((t) => t.name)).toEqual(['Aegis Idris-P', 'Anvil Carrack', 'Aegis Sabre'])
    expect(tiles[0]).toMatchObject({ to: '/ships/idris-p', note: 'Named James Holden', src: 'https://renders.scbridge.app/h-idris-p/512.webp' })
    expect(tiles[2].note).toBe('2 in your fleet')
    expect(tiles[1].note).toBeUndefined()
  })

  it('leaves out and logs a ship with no page', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const tiles = fleetTiles([ship('Mystery', null, 'small')])
    expect(tiles).toEqual([])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('orders sizes from capital down and counts each', () => {
    expect(sizeShares({ small: 2, capital: 1, large: 1 })).toEqual([
      { key: 'capital', label: 'Capital (1)', share: 0.25 },
      { key: 'large', label: 'Large (1)', share: 0.25 },
      { key: 'small', label: 'Small (2)', share: 0.5 },
    ])
  })

  it('counts Transporter as Transport and puts the biggest role first', () => {
    expect(roleShares(analysis().role_categories).map((r) => r.label)).toEqual(['Combat (2)', 'Transport (2)', 'Capital (1)'])
  })

  it('reads the numbers in words', () => {
    expect(overviewNumbers(analysis().overview)).toEqual([
      { label: 'Ships', value: '4' },
      { label: 'Cargo', value: '696', unit: 'SCU' },
      { label: 'Lifetime insurance', value: '2 of 4' },
      { label: 'Flight ready', value: '3 of 4' },
      { label: 'Crew to fly them all', value: '6 to 11' },
    ])
  })
})

describe('My hangar overview', () => {
  it('signed out, explains My hangar and offers sign in, with no fleet panels', () => {
    api.session = null
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'My hangar' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/register')
    expect(screen.getByRole('list', { name: 'What you get' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Your ships' })).not.toBeInTheDocument()
    expect(screen.queryByText(/ships in fleet/)).not.toBeInTheDocument()
  })

  it('signed in, shows the numbers, the fleet value and the fleet as tiles', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'My hangar' })).toBeInTheDocument()
    expect(screen.getByText('4 ships in fleet.')).toBeInTheDocument()
    expect(screen.getByText('$1,200.50')).toBeInTheDocument()
    expect(screen.getByText('2 of 4')).toBeInTheDocument()
    const tiles = within(screen.getByRole('list', { name: 'Your ships' })).getAllByRole('link')
    expect(tiles.map((t) => t.getAttribute('href'))).toEqual(['/ships/idris-p', '/ships/carrack', '/ships/sabre'])
    expect(screen.getByRole('list', { name: 'Ships by size' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Ships by role' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Insurance/ })).toHaveAttribute('href', '/insurance')
  })

  it('switches the fleet value to melt', () => {
    renderPage()
    fireEvent.click(screen.getByRole('radio', { name: 'Melt' }))
    expect(screen.getByText('$900')).toBeInTheDocument()
    expect(screen.getByText(/Melt value/)).toBeInTheDocument()
  })

  it('hides the pledge and melt choice when melt is unknown', () => {
    api.analysis = analysis({ overview: { ...analysis().overview, total_melt_value: null } })
    renderPage()
    expect(screen.queryByRole('radiogroup', { name: 'Show the fleet value as' })).not.toBeInTheDocument()
  })

  it('shows twelve tiles and a link to the whole fleet', () => {
    const many = Array.from({ length: 15 }, (_, i) => ship(`Ship ${String(i).padStart(2, '0')}`, `s${i}`, 'small'))
    api.analysis = analysis({ ships: many, overview: { ...analysis().overview, total_vehicles: 15 } })
    renderPage()
    expect(within(screen.getByRole('list', { name: 'Your ships' })).getAllByRole('link')).toHaveLength(12)
    expect(screen.getByRole('link', { name: 'See all 15 ships' })).toHaveAttribute('href', '/fleet')
  })

  it('with an empty fleet, says how to fill it', () => {
    api.analysis = analysis({ ships: [], overview: { ...analysis().overview, total_vehicles: 0 } })
    renderPage()
    expect(screen.getByRole('heading', { name: 'Your hangar is empty' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sync your hangar' })).toHaveAttribute('href', '/sync-import')
    expect(screen.queryByRole('list', { name: 'Your ships' })).not.toBeInTheDocument()
  })

  it('a failed request shows an error with a retry', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    api.analysis = null
    api.analysisError = 'Server error'
    renderPage()
    expect(screen.getByRole('alert')).toHaveTextContent("Your hangar didn't load")
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(api.refetch).toHaveBeenCalled()
    err.mockRestore()
  })
})
