import { describe, it, expect, vi } from 'vitest'
import { authErrorText, rememberReturn, returnTo, safePath, takeReturn } from './authFacts'

function fakeStorage() {
  const map = new Map()
  return {
    setItem: (k, v) => map.set(k, String(v)),
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    removeItem: (k) => map.delete(k),
  }
}

describe('returnTo', () => {
  it('keeps the whole address the player came from', () => {
    expect(returnTo({ from: { pathname: '/account', search: '?tab=password', hash: '#x' } })).toBe('/account?tab=password#x')
  })

  it('goes home with no state', () => {
    expect(returnTo(null)).toBe('/')
    expect(returnTo({})).toBe('/')
  })

  it('takes the old invitation link that put the query in pathname', () => {
    expect(returnTo({ from: { pathname: '/accept-invitation?id=inv1' } })).toBe('/accept-invitation?id=inv1')
  })

  it('takes a plain string', () => {
    expect(returnTo({ from: '/fleet?view=lineup' })).toBe('/fleet?view=lineup')
  })
})

describe('safePath', () => {
  it('refuses other sites', () => {
    expect(safePath('https://evil.test/')).toBe('/')
    expect(safePath('//evil.test/x')).toBe('/')
    expect(safePath('/\\evil.test')).toBe('/')
    expect(safePath(undefined)).toBe('/')
  })

  it('never sends a player back to a sign-in page', () => {
    expect(safePath('/login')).toBe('/')
    expect(safePath('/2fa?x=1')).toBe('/')
    expect(safePath('/register#top')).toBe('/')
  })
})

describe('rememberReturn and takeReturn', () => {
  it('hands the address across the two-factor reload once', () => {
    const storage = fakeStorage()
    rememberReturn('/orgs/test?tab=members', storage)
    expect(takeReturn(storage)).toBe('/orgs/test?tab=members')
    expect(takeReturn(storage)).toBe('/')
  })

  it('goes home when storage is blocked', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const blocked = { setItem: () => { throw new Error('blocked') }, getItem: () => { throw new Error('blocked') } }
    rememberReturn('/fleet', blocked)
    expect(takeReturn(blocked)).toBe('/')
    warn.mockRestore()
  })
})

describe('authErrorText', () => {
  it('says what went wrong and what to do for known codes', () => {
    expect(authErrorText({ code: 'INVALID_EMAIL_OR_PASSWORD' }, 'x')).toMatch(/don’t match an account.*reset your password/)
    expect(authErrorText({ code: 'EMAIL_NOT_VERIFIED' }, 'x')).toMatch(/haven’t confirmed your email/)
    expect(authErrorText({ code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' }, 'x')).toMatch(/Sign in instead/)
  })

  it('names rate limiting whatever the code', () => {
    expect(authErrorText({ status: 429, code: 'INVALID_CODE' }, 'x')).toMatch(/Wait a minute/)
  })

  it('uses the fallback for anything unknown, never the raw message', () => {
    expect(authErrorText({ code: 'SOMETHING_NEW', message: 'internal thing' }, 'Try again.')).toBe('Try again.')
    expect(authErrorText(null, 'Try again.')).toBe('Try again.')
  })
})
