// Pure rules for the Account security tabs (UX plan 54): Password,
// Two-factor, Passkeys and Sessions.

// The same rules the old form checked, said in sentences. null when fine.
export function checkNewPassword(password, confirm) {
  if (password !== confirm) return 'The two passwords don’t match.'
  if (password.length < 8) return 'Use at least 8 characters.'
  if (!/[a-zA-Z]/.test(password)) return 'Use at least one letter.'
  if (!/[0-9]/.test(password)) return 'Use at least one number.'
  return null
}

export const PASSWORD_HINT = 'At least 8 characters, with a letter and a number.'

// A session's browser and system, enough to tell devices apart ("Chrome on
// Windows"). iPhone and iPad user agents also say "Mac OS X", so iOS is
// checked first (the old page labelled iPhones "macOS"). null when neither
// is known.
export function deviceLabel(userAgent) {
  if (!userAgent) return null
  const ua = String(userAgent)
  const browser = /Edg\//.test(ua) ? 'Edge'
    : /Firefox\/|FxiOS\//.test(ua) ? 'Firefox'
    : /Chrome\/|CriOS\//.test(ua) ? 'Chrome'
    : /Safari\//.test(ua) ? 'Safari'
    : null
  const system = /iPhone|iPad|iPod/.test(ua) ? 'iOS'
    : /Android/.test(ua) ? 'Android'
    : /Windows NT/.test(ua) ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua) ? 'macOS'
    : /Linux/.test(ua) ? 'Linux'
    : null
  if (browser && system) return `${browser} on ${system}`
  return browser || system
}

// Sessions still live (Better Auth keeps expired ones until the nightly
// cleanup), this device first. A row without a token can't be signed out, so
// it is left out and logged.
export function liveSessions(sessions, currentToken, now = Date.now()) {
  const rows = []
  for (const s of sessions || []) {
    if (!s?.token) {
      console.warn('Account: session without a token left out', s?.id)
      continue
    }
    const ends = s.expiresAt ? new Date(s.expiresAt).getTime() : NaN
    if (!Number.isNaN(ends) && ends <= now) continue
    rows.push({ ...s, isCurrent: s.token === currentToken })
  }
  return rows.sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent))
}

// The key inside an otpauth:// link, for typing into an app by hand.
export function totpSecret(uri) {
  const match = String(uri || '').match(/[?&]secret=([A-Z2-7]+)/i)
  return match ? match[1] : null
}

export const passkeyName = (passkey) => (passkey?.name && String(passkey.name).trim()) || 'Passkey'

// A 6-digit code from an authenticator app, spaces allowed while typing.
export const cleanCode = (text) => String(text || '').replace(/\D/g, '').slice(0, 6)
