import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import PublicFleet from './index'

const session = vi.hoisted(() => ({ data: null }))
vi.mock('../../lib/auth-client', () => ({ useSession: () => ({ data: session.data, isPending: false }) }))

const side = { hash: 'abcdef0123456789', width: 2048, height: 512, view: 'side' }
const FLEET = {
  handle: 'Vengeance',
  ships: [
    { id: 1, vehicle_name: 'Carrack', vehicle_slug: 'carrack', manufacturer_name: 'Anvil Aerospace', custom_name: 'Jean-Luc', size_label: 'large', side_render: { ...side, metres_per_pixel: 0.0625, span_m: 126 }, length: 126 },
    { id: 2, vehicle_name: 'Gladius', vehicle_slug: 'gladius', side_render: side, length: 20 },
  ],
}

function renderAt(path, response) {
  global.fetch = vi.fn().mockResolvedValue(response)
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/u/:handle/fleet" element={<PublicFleet />} />
      </Routes>
    </MemoryRouter>,
  )
}
const ok = (data) => ({ ok: true, status: 200, json: async () => data })

describe('PublicFleet page', () => {
  beforeEach(() => { session.data = null })

  it('opens on the to-scale line-up, biggest first, each ship linking to its page', async () => {
    renderAt('/u/Vengeance/fleet', ok(FLEET))
    expect(await screen.findByRole('heading', { name: "Vengeance's fleet" })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'The fleet to scale' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Line-up' })).toHaveAttribute('aria-checked', 'true')
    const shipLinks = screen.getByRole('list', { name: 'Every ship in the line-up' }).querySelectorAll('a')
    expect([...shipLinks].map((a) => a.getAttribute('href'))).toEqual(['/ships/carrack', '/ships/gladius'])
  })

  it('switches to the list and keeps the choice in the address', async () => {
    renderAt('/u/Vengeance/fleet', ok(FLEET))
    fireEvent.click(await screen.findByRole('radio', { name: 'List' }))
    expect(screen.getByRole('list', { name: 'Ships' })).toBeInTheDocument()
    expect(screen.getByText('Named Jean-Luc')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Carrack' })).toHaveAttribute('href', '/ships/carrack')
  })

  it('opens the list from ?view=list', async () => {
    renderAt('/u/Vengeance/fleet?view=list', ok(FLEET))
    expect(await screen.findByRole('list', { name: 'Ships' })).toBeInTheDocument()
  })

  it('says the fleet is private when it is not shared', async () => {
    renderAt('/u/nobody/fleet', { ok: false, status: 404, json: async () => ({}) })
    expect(await screen.findByText('This fleet is private')).toBeInTheDocument()
    expect(screen.getByText(/no one has shared a fleet under the name “nobody”/)).toBeInTheDocument()
  })

  it('offers a retry when the fleet fails to load', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderAt('/u/Vengeance/fleet', { ok: false, status: 500, json: async () => ({}) })
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
    global.fetch.mockResolvedValue(ok(FLEET))
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: "Vengeance's fleet" })).toBeInTheDocument()
    err.mockRestore()
  })

  it('has a way back into SC Bridge, with sign in when signed out', async () => {
    renderAt('/u/Vengeance/fleet', ok(FLEET))
    await screen.findByRole('heading', { name: "Vengeance's fleet" })
    expect(screen.getByRole('link', { name: 'SC Bridge' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
  })

  it('offers the player their own fleet when signed in', async () => {
    session.data = { user: { id: 'u1' } }
    renderAt('/u/Vengeance/fleet', ok(FLEET))
    expect(await screen.findByRole('link', { name: 'Open your fleet' })).toHaveAttribute('href', '/fleet')
  })

  it('shows an empty fleet plainly', async () => {
    renderAt('/u/Vengeance/fleet', ok({ handle: 'Vengeance', ships: [] }))
    expect(await screen.findByText('No ships in this fleet yet')).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
  })
})
