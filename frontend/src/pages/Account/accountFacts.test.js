import { describe, it, expect, vi } from 'vitest'
import {
  accountTabs, tabFromAddress, roleLabel, rsiState, rsiFacts, verifiedBy,
  formatWhen, signInMethods, linkableProviders,
} from './accountFacts'

describe('accountTabs', () => {
  it('lists nine tabs with RSI accounts only behind the flag', () => {
    expect(accountTabs({ multiAccount: true }).map((t) => t.label)).toEqual([
      'Profile', 'RSI profile', 'RSI accounts', 'Linked accounts', 'Password',
      'Two-factor', 'Passkeys', 'Sessions', 'Data and privacy',
    ])
    expect(accountTabs().map((t) => t.id)).not.toContain('rsi-accounts')
  })
})

describe('tabFromAddress', () => {
  const tabs = accountTabs({ multiAccount: false })
  it('opens ?tab= first, then an old hash, else Profile', () => {
    expect(tabFromAddress('linked', '', tabs)).toBe('linked')
    expect(tabFromAddress(null, '#section-rsi', tabs)).toBe('rsi')
    expect(tabFromAddress(null, '#section-2fa', tabs)).toBe('two-factor')
    expect(tabFromAddress('nonsense', '', tabs)).toBe('profile')
    expect(tabFromAddress('rsi-accounts', '', tabs)).toBe('profile')
  })
})

describe('roleLabel', () => {
  it('names admins only', () => {
    expect(roleLabel('super_admin')).toBe('Super admin')
    expect(roleLabel('admin')).toBe('Admin')
    expect(roleLabel('user')).toBeNull()
  })
})

describe('rsiState', () => {
  const profile = { handle: 'Jean', verified_handle: 'Jean' }
  it('tells the five states apart', () => {
    expect(rsiState({ loading: true })).toBe('loading')
    expect(rsiState({ profile, verification: { verified: true } })).toBe('verified')
    expect(rsiState({ profile: { handle: 'New', verified_handle: 'Jean' }, verification: { verified: true } })).toBe('handle-changed')
    expect(rsiState({ verification: { pending: true } })).toBe('pending')
    expect(rsiState({ extensionProfile: { rsi_handle: 'Jean' }, verification: { verified: false } })).toBe('unverified')
    expect(rsiState({ verification: { verified: false } })).toBe('none')
  })
})

describe('rsiFacts', () => {
  it('prefers the RSI profile, hides a name equal to the handle and drops bad orgs', () => {
    const f = rsiFacts({ handle: 'Jean', display_name: 'Jean', orgs: [{ slug: 'A', name: 'Alpha' }, { slug: 'B' }] }, { rsi_handle: 'X', enlisted_since: 'Nov 2013' })
    expect(f.handle).toBe('Jean')
    expect(f.displayName).toBeNull()
    expect(f.enlisted).toBe('Nov 2013')
    expect(f.orgs).toEqual([{ slug: 'A', name: 'Alpha' }])
  })
  it('says how the profile was verified', () => {
    expect(verifiedBy({ source: 'extension' })).toBe('Verified by the extension')
    expect(verifiedBy({ source: 'manual' })).toBe('Verified')
  })
})

describe('formatWhen', () => {
  it('reads ISO and D1 times in the given zone', () => {
    expect(formatWhen('2026-12-20T10:00:00Z', 'Pacific/Auckland')).toBe('20 Dec 2026, 11:00 pm')
    expect(formatWhen('2026-12-20 10:00:00', 'UTC')).toBe('20 Dec 2026, 10:00 am')
  })
  it('gives null and logs an unreadable date', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(formatWhen('soon', 'UTC')).toBeNull()
    expect(formatWhen(null, 'UTC')).toBeNull()
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })
})

describe('sign-in methods', () => {
  it('lets a method go only while another is left', () => {
    expect(signInMethods(['discord'])).toEqual([{ id: 'discord', label: 'Discord', isPassword: false, canUnlink: false }])
    const two = signInMethods(['credential', 'discord'])
    expect(two[0]).toMatchObject({ label: 'Password', isPassword: true, canUnlink: false })
    expect(two[1]).toMatchObject({ label: 'Discord', canUnlink: true })
  })
  it('offers known providers not yet linked', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(linkableProviders(['discord'], ['discord', 'google', 'myspace'])).toEqual([{ id: 'google', label: 'Google' }])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})
