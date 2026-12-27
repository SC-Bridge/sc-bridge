import { describe, it, expect, vi } from 'vitest'
import { checkNewPassword, deviceLabel, liveSessions, totpSecret, passkeyName, cleanCode } from './securityFacts'

describe('checkNewPassword', () => {
  it('keeps the old rules', () => {
    expect(checkNewPassword('abc12345', 'abc12346')).toBe('The two passwords don’t match.')
    expect(checkNewPassword('ab1', 'ab1')).toBe('Use at least 8 characters.')
    expect(checkNewPassword('12345678', '12345678')).toBe('Use at least one letter.')
    expect(checkNewPassword('abcdefgh', 'abcdefgh')).toBe('Use at least one number.')
    expect(checkNewPassword('abcdefg1', 'abcdefg1')).toBeNull()
  })
})

describe('deviceLabel', () => {
  it('names the browser and system, iPhones as iOS', () => {
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36')).toBe('Chrome on Windows')
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1')).toBe('Safari on iOS')
    expect(deviceLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15')).toBe('Safari on macOS')
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36 Edg/131.0')).toBe('Edge on Windows')
    expect(deviceLabel('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0')).toBe('Firefox on Linux')
    expect(deviceLabel('curl/8.0')).toBeNull()
    expect(deviceLabel(null)).toBeNull()
  })
})

describe('liveSessions', () => {
  it('drops expired sessions and puts this device first', () => {
    const now = Date.parse('2026-12-27T00:00:00Z')
    const rows = liveSessions([
      { id: 'a', token: 'ta', expiresAt: '2027-01-01T00:00:00Z' },
      { id: 'b', token: 'tb', expiresAt: '2026-01-01T00:00:00Z' },
      { id: 'c', token: 'tc', expiresAt: '2027-06-01T00:00:00Z' },
    ], 'tc', now)
    expect(rows.map((r) => r.id)).toEqual(['c', 'a'])
    expect(rows[0].isCurrent).toBe(true)
  })

  it('leaves out and logs a session without a token', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(liveSessions([{ id: 'x' }], 't')).toEqual([])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})

describe('small helpers', () => {
  it('reads the key from an otpauth link', () => {
    expect(totpSecret('otpauth://totp/SC%20Bridge:me?secret=JBSWY3DPEHPK3PXP&issuer=SC%20Bridge')).toBe('JBSWY3DPEHPK3PXP')
    expect(totpSecret('nonsense')).toBeNull()
  })

  it('names a passkey without a name', () => {
    expect(passkeyName({ name: 'YubiKey' })).toBe('YubiKey')
    expect(passkeyName({ name: '  ' })).toBe('Passkey')
    expect(passkeyName({})).toBe('Passkey')
  })

  it('keeps six digits of a code', () => {
    expect(cleanCode('123 456 7')).toBe('123456')
  })
})
