import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import HangarCleanupSignedOut from './HangarCleanupSignedOut'

describe('HangarCleanupSignedOut', () => {
  it('says what the page does and offers sign in, with no empty panels', () => {
    render(<MemoryRouter><HangarCleanupSignedOut /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1, name: 'Hangar cleanup' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/login')
    expect(screen.getByRole('link', { name: 'Create an account' }).getAttribute('href')).toBe('/register')
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(2)
  })
})
