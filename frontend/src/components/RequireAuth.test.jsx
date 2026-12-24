import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import RequireAuth from './RequireAuth'

const auth = vi.hoisted(() => ({ session: null, isPending: false }))
vi.mock('../lib/auth-client', () => ({
  useSession: () => ({ data: auth.session, isPending: auth.isPending }),
}))

function renderAt(element) {
  return render(
    <MemoryRouter initialEntries={['/fleet']}>
      <Routes>
        <Route path="/fleet" element={element} />
        <Route path="/login" element={<p>Sign-in page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('RequireAuth', () => {
  beforeEach(() => { auth.session = null; auth.isPending = false })

  it('shows the page to a signed-in player', () => {
    auth.session = { user: { id: 'u1' } }
    renderAt(<RequireAuth signedOut={<p>Explained</p>}><p>The page</p></RequireAuth>)
    expect(screen.getByText('The page')).toBeInTheDocument()
    expect(screen.queryByText('Explained')).toBeNull()
  })

  it('signed out, shows the signed-out view when the route gives one', () => {
    renderAt(<RequireAuth signedOut={<p>Explained</p>}><p>The page</p></RequireAuth>)
    expect(screen.getByText('Explained')).toBeInTheDocument()
    expect(screen.queryByText('The page')).toBeNull()
  })

  it('signed out, sends the player to sign in when there is no signed-out view', () => {
    renderAt(<RequireAuth><p>The page</p></RequireAuth>)
    expect(screen.getByText('Sign-in page')).toBeInTheDocument()
  })
})
