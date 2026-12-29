import { createContext, createElement, useContext, useState, useEffect, useRef, useCallback } from 'react'
import { useSession } from '../lib/auth-client'
import { usePreferences, setPreferences as persistPreferences } from './useAPI'

// Themes a player may pick. Must match `var allowed` in the boot script in
// index.html (a test checks this). Dark stays the default (plan 58).
export const THEMES = ['dark', 'light']

// The browser bar colour on phones: each theme's page background (--bg-page).
const BAR_COLOUR = { dark: '#15171b', light: '#eceef1' }

const STORAGE_KEY = 'theme'
const FALLBACK = 'dark'

function readLocal(allowed) {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (allowed.includes(stored)) return stored
  } catch {}
  return FALLBACK
}

function storeLocal(theme) {
  try { localStorage.setItem(STORAGE_KEY, theme) } catch {}
}

/**
 * The page theme (UX overhaul plan 06). Mirrors useFontPreference: the browser's
 * theme first, the account's second, and the account wins once sign-in is known.
 * Signing out leaves the browser's theme alone. `allowed` is for tests.
 */
export default function useTheme(allowed = THEMES) {
  const { data: session } = useSession()
  const isLoggedIn = !!session?.user
  const { data: prefs, loading: prefsLoading } = usePreferences({ skip: !isLoggedIn })

  const [theme, setThemeState] = useState(() => readLocal(allowed))
  const hasSynced = useRef(false)

  useEffect(() => {
    if (prefsLoading || !isLoggedIn || !prefs || hasSynced.current) return
    hasSynced.current = true
    const accountTheme = prefs.theme
    if (allowed.includes(accountTheme)) {
      setThemeState(accountTheme)
      storeLocal(accountTheme)
    }
  }, [prefs, prefsLoading, isLoggedIn, allowed])

  useEffect(() => {
    if (!isLoggedIn) hasSynced.current = false
  }, [isLoggedIn])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR_COLOUR[theme])
  }, [theme])

  const setTheme = useCallback((next) => {
    if (!allowed.includes(next)) return
    setThemeState(next)
    storeLocal(next)
    if (isLoggedIn) persistPreferences({ theme: next }).catch(() => {})
  }, [allowed, isLoggedIn])

  return { theme, setTheme }
}

const ThemeContext = createContext(null)

// One theme for the whole app: App renders this once, and the light/dark
// switch in the account menu and the phone menu reads it with useThemeChoice.
export function ThemeProvider({ children }) {
  return createElement(ThemeContext.Provider, { value: useTheme() }, children)
}

export function useThemeChoice() {
  return useContext(ThemeContext) ?? { theme: FALLBACK, setTheme: () => {} }
}
