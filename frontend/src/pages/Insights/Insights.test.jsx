import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import Insights from './index'
import InsightsSignedOut from './InsightsSignedOut'

const api = vi.hoisted(() => ({
  analysis: null,
  analysisError: null,
  refetch: vi.fn(),
  keys: true,
  history: [],
  historyError: null,
  historyRefetch: vi.fn(),
  deleteAnalysis: vi.fn(),
  latest: { analysis: '## Summary\n\nLeans to **combat**.', created_at: '2026-12-20T09:15:00Z', provider: 'anthropic', model: 'm', vehicle_count: 4 },
  models: [{ id: 'm', name: 'Model M' }],
  chats: { chats: [] },
}))

vi.mock('../../hooks/useAPI', () => ({
  useAnalysis: () => ({ data: api.analysis, loading: false, error: api.analysisError, refetch: api.refetch }),
  useStatus: () => ({ data: { features: { multiAccount: false } }, loading: false }),
  useRsiAccounts: () => ({ data: null, error: null }),
  useLLMConfig: () => ({ data: { providers: { anthropic: { api_key_set: api.keys, model: 'm' } } }, loading: false, refetch: vi.fn() }),
  useLatestAIAnalysis: () => ({ data: api.latest, loading: false }),
  useLLMModels: () => ({ models: api.models, loading: false, refresh: vi.fn() }),
  useAIAnalysisHistory: () => ({ data: { history: api.history }, loading: false, error: api.historyError, refetch: api.historyRefetch }),
  deleteAIAnalysis: (...a) => api.deleteAnalysis(...a),
  generateAIAnalysis: vi.fn(),
  setLLMConfig: vi.fn(),
  useChats: () => ({ data: api.chats, refetch: vi.fn() }),
  useChat: () => ({ data: null }),
  sendChatMessage: vi.fn(),
  deleteChat: vi.fn(),
  renameChat: vi.fn(),
}))

// jsdom has no scrollTo (the chat keeps its thread scrolled) and does not
// open <details> on a click, so a row is opened the way the browser would.
Element.prototype.scrollTo = vi.fn()

function openRow(list, name) {
  const details = within(list).getByText(name).closest('details')
  details.open = true
  fireEvent(details, new Event('toggle'))
}

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}

const renderAt = (path) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      {['/insights', '/analysis', '/analysis/history'].map((p) => <Route key={p} path={p} element={<><Insights /><Where /></>} />)}
    </Routes>
  </MemoryRouter>,
)

const ANALYSIS = {
  overview: { total_vehicles: 4, lti_count: 2, non_lti_count: 1, flight_ready: 4, total_cargo: 100, min_crew: 4, max_crew: 6 },
  size_distribution: { small: 3, large: 1 },
  role_categories: { Combat: ['Arrow', 'Arrow', 'Gladius'], Cargo: ['Hull A'] },
  gap_analysis: [{ role: 'Refuelling', priority: 'high', description: 'No ship can refuel.', suggestions: [{ name: 'Starfarer', slug: 'starfarer' }] }],
  redundancies: [{ role: 'Light Fighter', ships: [{ name: 'Arrow', slug: 'arrow', fleet_id: 1 }, { name: 'Arrow', slug: 'arrow', fleet_id: 2 }, { name: 'Gladius', slug: 'gladius', fleet_id: 3 }] }],
  insurance_summary: { non_lti_ships: [{ ship_name: 'Hull A', pledge_cost: '$300.00 USD' }] },
}

describe('Insights tabs', () => {
  beforeEach(() => {
    api.analysis = ANALYSIS
    api.analysisError = null
    api.keys = true
    api.history = []
    api.historyError = null
  })

  it.each([
    ['/insights', 'Fleet'],
    ['/analysis', 'AI analysis'],
    ['/analysis/history', 'History'],
  ])('%s opens the %s tab', (path, name) => {
    renderAt(path)
    expect(screen.getByRole('heading', { level: 1, name: 'Insights' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true')
  })

  it('switching tab goes to its address and keeps the account filter', () => {
    renderAt('/insights?accts=2&other=x')
    fireEvent.click(screen.getByRole('tab', { name: 'AI analysis' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/analysis?accts=2')
    fireEvent.click(screen.getByRole('tab', { name: 'History' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/analysis/history?accts=2')
    fireEvent.click(screen.getByRole('tab', { name: 'Fleet' }))
    expect(screen.getByTestId('where').textContent).toBe('/insights?accts=2')
  })
})

describe('Fleet tab', () => {
  beforeEach(() => {
    api.analysis = ANALYSIS
    api.analysisError = null
  })

  it('shows sizes and roles as bars with the share in words', () => {
    renderAt('/insights')
    const sizes = screen.getByRole('list', { name: 'Ships by size' })
    expect(within(sizes).getByText('75%')).toBeInTheDocument()
    const roles = screen.getByRole('list', { name: 'Ships by role' })
    expect(within(roles).getByText('Combat (3)')).toBeInTheDocument()
  })

  it('opens a role to list its ships, copies folded', () => {
    renderAt('/insights')
    const list = screen.getByRole('list', { name: 'Which ships fill each role' })
    openRow(list, 'Combat')
    expect(within(list).getByText('Arrow × 2')).toBeInTheDocument()
  })

  it('lists gaps with priority in words and a link to each suggested ship', () => {
    renderAt('/insights')
    const gaps = screen.getByRole('list', { name: 'Roles your fleet lacks' })
    expect(within(gaps).getByText('High priority')).toBeInTheDocument()
    expect(within(gaps).getByRole('link', { name: 'Starfarer' })).toHaveAttribute('href', '/ships/starfarer')
  })

  it('opens overlapping ships to their loadouts', () => {
    renderAt('/insights')
    const overlaps = screen.getByRole('list', { name: 'Ships that do the same job' })
    openRow(overlaps, 'Light Fighter')
    expect(within(overlaps).getByRole('link', { name: 'Arrow × 2' })).toHaveAttribute('href', '/loadout/arrow?fleet_id=1')
  })

  it('counts insurance and names costly ships without lifetime cover', () => {
    renderAt('/insights')
    expect(screen.getByText('Insurance not known')).toBeInTheDocument()
    expect(screen.getByText('1 ship pledged for over $200 without lifetime insurance')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: "See every ship's insurance" })).toHaveAttribute('href', '/insurance')
  })

  it('says so when nothing is missing or doubled', () => {
    api.analysis = { ...ANALYSIS, gap_analysis: [], redundancies: [] }
    renderAt('/insights')
    expect(screen.getByText('Your fleet covers every role we check for.')).toBeInTheDocument()
    expect(screen.getByText('No two of your ships do quite the same job.')).toBeInTheDocument()
  })

  it('an empty fleet offers a sync', () => {
    api.analysis = { overview: { total_vehicles: 0 } }
    renderAt('/insights')
    expect(screen.getByRole('heading', { name: 'Your fleet is empty' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sync your hangar' })).toHaveAttribute('href', '/sync-import')
  })

  it('a failed request shows an error with retry', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    api.analysis = null
    api.analysisError = 'boom'
    renderAt('/insights')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(api.refetch).toHaveBeenCalled()
    err.mockRestore()
  })
})

describe('AI analysis tab', () => {
  beforeEach(() => { api.keys = true })

  it('shows the latest analysis with its facts', () => {
    renderAt('/analysis')
    expect(screen.getByRole('heading', { name: 'Latest analysis' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Summary' })).toBeInTheDocument()
    expect(screen.getByText(/^Claude, m, 4 ships, 20 Dec 2026$/)).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Claude model' })).toHaveValue('m')
  })

  it('switches to the chat', () => {
    renderAt('/analysis')
    fireEvent.click(screen.getByRole('radio', { name: 'Chat about my fleet' }))
    expect(screen.getByRole('textbox', { name: 'Message' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Latest analysis' })).not.toBeInTheDocument()
  })

  it('without a key it explains and links to Settings', () => {
    api.keys = false
    renderAt('/analysis')
    expect(screen.getByRole('heading', { name: 'Add an AI key to analyse your fleet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add a key in Settings' })).toHaveAttribute('href', '/settings')
  })
})

describe('History tab', () => {
  beforeEach(() => {
    api.historyError = null
    api.deleteAnalysis = vi.fn().mockResolvedValue({ ok: true })
    api.history = [
      { id: 12, created_at: '2026-12-20T09:15:00Z', provider: 'anthropic', model: 'm', vehicle_count: 4, analysis: '## Twelve' },
      { id: 9, created_at: '2026-11-02T18:40:00Z', provider: 'openai', model: 'g', vehicle_count: 3, analysis: '## Nine' },
    ]
  })

  it('lists saved analyses and opens the one in ?id=', () => {
    renderAt('/analysis/history?id=9')
    expect(screen.getByText('2 saved analyses, newest first.')).toBeInTheDocument()
    expect(screen.getByText('ChatGPT, g, 3 ships')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Nine' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Twelve' })).not.toBeInTheDocument()
  })

  it('asks before deleting', async () => {
    renderAt('/analysis/history?id=9')
    fireEvent.click(screen.getByRole('button', { name: 'Delete this analysis' }))
    expect(api.deleteAnalysis).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(api.deleteAnalysis).toHaveBeenCalledWith(9))
  })

  it('with none saved it points to the AI analysis tab', () => {
    api.history = []
    renderAt('/analysis/history')
    expect(screen.getByRole('heading', { name: 'No analyses yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Generate an analysis' })).toHaveAttribute('href', '/analysis')
  })

  it('a failed request shows an error with retry', () => {
    api.historyError = 'boom'
    renderAt('/analysis/history')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(api.historyRefetch).toHaveBeenCalled()
  })
})

describe('Signed out', () => {
  it('explains the page and offers sign in', () => {
    render(<MemoryRouter><InsightsSignedOut /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1, name: 'Insights' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('list', { name: 'What you get' }).children.length).toBe(5)
  })
})
