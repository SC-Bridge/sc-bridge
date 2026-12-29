import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'

// UX overhaul plan 06: useTheme. Local first, account second; the account wins on sign-in.

const session = { data: null }
const prefsState = { data: null, loading: false }
const persist = vi.fn()

vi.mock('../lib/auth-client', () => ({ useSession: () => session }))
vi.mock('./useAPI', () => ({
  usePreferences: () => prefsState,
  setPreferences: (...args) => persist(...args),
}))

const { default: useTheme, THEMES } = await import('./useTheme')

const BOTH = ['dark', 'light']
const DARK_ONLY = ['dark']
const html = () => document.documentElement.getAttribute('data-theme')

function signIn(prefs) {
  session.data = { user: { id: 'u1' } }
  prefsState.data = prefs
  prefsState.loading = false
}

beforeEach(() => {
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
  session.data = null
  prefsState.data = null
  prefsState.loading = false
  persist.mockReset()
  persist.mockResolvedValue({ ok: true })
})

describe('useTheme', () => {
  it('allows dark and light (plan 58)', () => {
    expect(THEMES).toEqual(['dark', 'light'])
  })

  it('matches the boot script allow-list in index.html', () => {
    const htmlSrc = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')
    const m = htmlSrc.match(/var allowed = \[([^\]]*)\];/)
    const bootAllowed = m[1].split(',').map((s) => s.trim().replace(/'/g, ''))
    expect(bootAllowed).toEqual(THEMES)
  })

  it('starts from the browser theme and marks the page', () => {
    localStorage.setItem('theme', 'light')
    const { result } = renderHook(() => useTheme(BOTH))
    expect(result.current.theme).toBe('light')
    expect(html()).toBe('light')
  })

  it('falls back to dark for a stored theme that is not allowed', () => {
    localStorage.setItem('theme', 'light')
    const { result } = renderHook(() => useTheme(DARK_ONLY))
    expect(result.current.theme).toBe('dark')
    expect(html()).toBe('dark')
  })

  it('setTheme updates data-theme and localStorage, and not the account when signed out', () => {
    const { result } = renderHook(() => useTheme(BOTH))
    act(() => result.current.setTheme('light'))
    expect(html()).toBe('light')
    expect(localStorage.getItem('theme')).toBe('light')
    expect(persist).not.toHaveBeenCalled()
  })

  it('setTheme saves to the account when signed in', () => {
    signIn({})
    const { result } = renderHook(() => useTheme(BOTH))
    act(() => result.current.setTheme('light'))
    expect(persist).toHaveBeenCalledWith({ theme: 'light' })
  })

  it('setTheme ignores a theme that is not allowed', () => {
    signIn({})
    const { result } = renderHook(() => useTheme(DARK_ONLY))
    act(() => result.current.setTheme('light'))
    expect(result.current.theme).toBe('dark')
    expect(html()).toBe('dark')
    expect(localStorage.getItem('theme')).toBeNull()
    expect(persist).not.toHaveBeenCalled()
  })

  it('keeps the local theme quietly when saving to the account fails', async () => {
    signIn({})
    persist.mockRejectedValue(new Error('network'))
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderHook(() => useTheme(BOTH))
    act(() => result.current.setTheme('light'))
    await waitFor(() => expect(persist).toHaveBeenCalled())
    await Promise.resolve()
    expect(result.current.theme).toBe('light')
    expect(localStorage.getItem('theme')).toBe('light')
    expect(errors).not.toHaveBeenCalled()
    errors.mockRestore()
  })

  it('applies and stores the account theme when it differs from the browser', async () => {
    localStorage.setItem('theme', 'dark')
    signIn({ theme: 'light' })
    const { result } = renderHook(() => useTheme(BOTH))
    await waitFor(() => expect(result.current.theme).toBe('light'))
    expect(html()).toBe('light')
    expect(localStorage.getItem('theme')).toBe('light')
    expect(persist).not.toHaveBeenCalled()
  })

  it('ignores an account theme that is not allowed', () => {
    signIn({ theme: 'light' })
    const { result } = renderHook(() => useTheme(DARK_ONLY))
    expect(result.current.theme).toBe('dark')
    expect(html()).toBe('dark')
    expect(localStorage.getItem('theme')).toBeNull()
  })

  it('keeps the local theme after sign-out', () => {
    signIn({ theme: 'light' })
    const { result, rerender } = renderHook(() => useTheme(BOTH))
    expect(result.current.theme).toBe('light')
    session.data = null
    prefsState.data = null
    rerender()
    expect(result.current.theme).toBe('light')
    expect(localStorage.getItem('theme')).toBe('light')
  })
})
