import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import RequireRole from './RequireRole'

const useSession = vi.fn()
vi.mock('../lib/auth-client', () => ({ useSession: () => useSession() }))

function renderAt(role) {
  useSession.mockReturnValue({ data: role ? { user: { role } } : null })
  render(
    <MemoryRouter initialEntries={['/ui-kit']}>
      <Routes>
        <Route path="/ui-kit" element={<RequireRole roles={['admin', 'super_admin']}><p>kit</p></RequireRole>} />
        <Route path="/dashboard" element={<p>dashboard</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('RequireRole', () => {
  it.each(['admin', 'super_admin'])('lets %s through', (role) => {
    renderAt(role)
    expect(screen.getByText('kit')).toBeInTheDocument()
  })

  it.each(['user', null])('sends %s to the dashboard', (role) => {
    renderAt(role)
    expect(screen.getByText('dashboard')).toBeInTheDocument()
    expect(screen.queryByText('kit')).toBeNull()
  })
})

describe('/ui-kit route', () => {
  it('is wrapped in RequireRole for admins only', () => {
    const app = readFileSync(resolve(process.cwd(), 'src/App.jsx'), 'utf8')
    const line = app.split('\n').find((l) => l.includes('path="/ui-kit"'))
    expect(line).toBeDefined()
    expect(line).toMatch(/<RequireRole roles=\{\["admin", "super_admin"\]\}><UiKit \/><\/RequireRole>/)
  })
})
