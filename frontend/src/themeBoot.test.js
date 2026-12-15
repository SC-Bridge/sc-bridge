import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'

// index.html's inline theme boot (UX overhaul plan 04, theme-choice flow stage 1).
// It sets data-theme on <html> before any stylesheet or app script, so the first
// frame is already in the right theme. Every failure path lands on dark.
const html = readFileSync(resolve(__dirname, '../index.html'), 'utf-8')
const boot = html.match(/<script data-theme-boot>([\s\S]*?)<\/script>/)?.[1]

function runBoot(getItem) {
  const attrs = {}
  const fakeDocument = { documentElement: { setAttribute: (k, v) => { attrs[k] = v } } }
  const fakeStorage = { getItem }
  new Function('document', 'localStorage', boot)(fakeDocument, fakeStorage)
  return attrs['data-theme']
}

describe('index.html theme boot', () => {
  it('runs before any stylesheet and before the app script', () => {
    expect(boot).toBeTruthy()
    const at = html.indexOf('data-theme-boot')
    expect(at).toBeLessThan(html.indexOf('rel="stylesheet"'))
    expect(at).toBeLessThan(html.indexOf('type="module"'))
  })

  it('sets dark when nothing is stored', () => {
    expect(runBoot(() => null)).toBe('dark')
  })

  it('keeps a stored theme that is allowed', () => {
    expect(runBoot(() => 'dark')).toBe('dark')
  })

  it('sets dark when the stored theme is not allowed yet', () => {
    expect(runBoot(() => 'light')).toBe('dark')
  })

  it('sets dark when the stored value is unknown', () => {
    expect(runBoot(() => 'neon')).toBe('dark')
  })

  it('sets dark when storage throws', () => {
    expect(runBoot(() => { throw new Error('SecurityError') })).toBe('dark')
  })

  it('allows only dark until the light switch ships', () => {
    expect(boot).toMatch(/var allowed = \['dark'\];/)
  })
})
