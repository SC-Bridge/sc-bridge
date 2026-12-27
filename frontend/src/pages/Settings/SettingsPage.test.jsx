import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import Settings from './index'
import SettingsSignedOut from './SettingsSignedOut'
import { PrivacyModeProvider } from '../../hooks/usePrivacyMode'
import { TimezoneProvider } from '../../hooks/useTimezone'

const LIVE = { code: '4.10.3-live', channel: 'LIVE', is_default: 1, build_number: '1' }

let llm
let calls
function mockApi({ patches = [LIVE], llmFails = false, failPut = null } = {}) {
  calls = []
  global.fetch = vi.fn((url, opts = {}) => {
    const u = String(url)
    const method = opts.method || 'GET'
    const body = opts.body ? JSON.parse(opts.body) : undefined
    calls.push({ u, method, body })
    const ok = (data) => Promise.resolve({ ok: true, status: 200, json: async () => data })
    if (u.includes('/api/patches')) return ok(patches)
    if (u.includes('/api/settings/preferences')) return ok({ timezone: 'Pacific/Auckland' })
    if (u.includes('/api/settings/llm-config')) {
      if (method === 'PUT') {
        if (failPut) return Promise.resolve({ ok: false, status: 400, json: async () => ({ error: failPut }) })
        llm.providers[body.provider] = body.api_key ? { api_key_set: true, api_key_mask: 'sk-…zz' } : { api_key_set: false }
        return ok({ ok: true })
      }
      if (llmFails) return Promise.resolve({ ok: false, status: 500, json: async () => ({ error: 'boom' }) })
      return ok(llm)
    }
    if (u.includes('/api/llm/test-connection')) return ok({ models: [{}, {}, {}] })
    return ok({})
  })
}

function renderSettings() {
  return render(
    <MemoryRouter>
      <TimezoneProvider>
        <PrivacyModeProvider>
          <Settings />
        </PrivacyModeProvider>
      </TimezoneProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  llm = { providers: { anthropic: { api_key_set: true, api_key_mask: 'sk-ant-…a1b2' }, openai: { api_key_set: false }, google: { api_key_set: false } } }
  localStorage.clear()
  mockApi()
})
afterEach(() => {
  vi.restoreAllMocks()
  document.documentElement.style.removeProperty('--font-body')
})

describe('Settings', () => {
  it('has one h1 and a section per setting', async () => {
    renderSettings()
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    for (const name of ['Display', 'Privacy', 'Time zone', 'AI providers']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument()
    }
    await screen.findByText('Claude: key saved')
  })

  it('changes the page font the moment a font is picked', () => {
    renderSettings()
    fireEvent.click(screen.getByRole('radio', { name: 'Lexend' }))
    expect(screen.getByRole('radio', { name: 'Lexend' })).toBeChecked()
    expect(document.documentElement.style.getPropertyValue('--font-body')).toBe('"Lexend"')
  })

  it('shows the stealth share slider only in stealth mode, with an example', () => {
    renderSettings()
    expect(screen.queryByRole('slider')).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Stealth' }))
    const slider = screen.getByRole('slider', { name: 'Share of the real value to show' })
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(screen.getByText('A $1,000 ship shows as $110.')).toBeInTheDocument()
  })

  it('picks a time zone from a labelled list and says the time there', async () => {
    renderSettings()
    const select = screen.getByLabelText('Your time zone')
    await waitFor(() => expect(select).toHaveValue('Pacific/Auckland'))
    fireEvent.change(select, { target: { value: 'Europe/London' } })
    expect(select).toHaveValue('Europe/London')
    expect(screen.getByText(/^The time there now: \d{1,2} [A-Z][a-z]{2} \d{4}, \d{1,2}:\d{2} [ap]m$/)).toBeInTheDocument()
  })
})

describe('Settings, AI providers', () => {
  it('saves a key, names the provider and clears the box', async () => {
    renderSettings()
    await screen.findByText('Claude: key saved')
    fireEvent.click(screen.getByRole('radio', { name: 'ChatGPT' }))
    expect(screen.getByText('No OpenAI key saved.')).toBeInTheDocument()
    const box = screen.getByLabelText('ChatGPT API key')
    expect(box).toHaveAttribute('type', 'password')
    fireEvent.change(box, { target: { value: 'sk-new' } })
    fireEvent.click(screen.getByLabelText('Show the key'))
    expect(box).toHaveAttribute('type', 'text')
    fireEvent.click(screen.getByRole('button', { name: 'Save the key' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Your ChatGPT key is saved.')
    expect(calls.find((c) => c.method === 'PUT').body).toEqual({ provider: 'openai', api_key: 'sk-new' })
    expect(screen.getByLabelText(/New ChatGPT key/)).toHaveValue('')
  })

  it('tests a key and says how many models it opens', async () => {
    renderSettings()
    await screen.findByText('Claude: key saved')
    fireEvent.change(screen.getByLabelText(/New Claude key/), { target: { value: 'sk-x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Test the key' }))
    expect(await screen.findByRole('status')).toHaveTextContent('The key works. Claude offers 3 models with it.')
  })

  it('asks before removing a key', async () => {
    renderSettings()
    await screen.findByText('Claude: key saved')
    fireEvent.click(screen.getByRole('button', { name: 'Remove the key' }))
    const dialog = await screen.findByRole('dialog', { name: 'Remove your Claude key?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove the key' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Your Claude key is removed.')
    expect(calls.find((c) => c.method === 'PUT').body).toEqual({ provider: 'anthropic', api_key: '' })
  })

  it('says when a save fails', async () => {
    mockApi({ failPut: 'Invalid key' })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderSettings()
    await screen.findByText('Claude: key saved')
    fireEvent.change(screen.getByLabelText(/New Claude key/), { target: { value: 'bad' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save the key' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid key')
  })

  it('offers a retry when the keys fail to load', async () => {
    mockApi({ llmFails: true })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderSettings()
    expect(await screen.findByText("Your AI keys didn't load")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

function Where() {
  const loc = useLocation()
  return <p data-testid="where">{loc.pathname}|{loc.state?.from?.pathname ?? ''}</p>
}

describe('Settings signed out', () => {
  it('says what Settings holds and offers sign in back here', () => {
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <Routes>
          <Route path="/settings" element={<SettingsSignedOut />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'What you can set' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'Sign in' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/login|/settings')
  })
})
