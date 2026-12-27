// Pure rules for the sign-in pages (UX plan 55): where to go after signing
// in, and Better Auth's errors said in sentences.
export { checkNewPassword, PASSWORD_HINT } from '../Account/securityFacts'

const RETURN_KEY = 'signInReturnTo'

// Pages a player should never be sent back to after signing in.
const SIGN_IN_PATHS = ['/login', '/register', '/forgot-password', '/reset-password', '/2fa', '/verify-email']

// Only this site's own paths: a full URL or "//other.site" goes home instead.
export function safePath(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || path.startsWith('/\\')) return '/'
  const pathname = path.split(/[?#]/)[0]
  if (SIGN_IN_PATHS.includes(pathname)) return '/'
  return path
}

// The full address the player came from (path, query and hash), passed by
// RequireAuth and the "Sign in" links as router state. Home when there is none.
export function returnTo(state) {
  const from = state?.from
  if (!from) return '/'
  if (typeof from === 'string') return safePath(from)
  return safePath(`${from.pathname || ''}${from.search || ''}${from.hash || ''}`)
}

// The two-factor step reloads the page (auth-client sends the browser to
// /2fa), so the router state is lost: the address waits in sessionStorage.
export function rememberReturn(path, storage = globalThis.sessionStorage) {
  try {
    storage.setItem(RETURN_KEY, safePath(path))
  } catch (err) {
    console.warn('Could not keep the return address for two-factor', err)
  }
}

export function takeReturn(storage = globalThis.sessionStorage) {
  try {
    const path = storage.getItem(RETURN_KEY)
    storage.removeItem(RETURN_KEY)
    return safePath(path)
  } catch (err) {
    console.warn('Could not read the return address for two-factor', err)
    return '/'
  }
}

const MESSAGES = {
  INVALID_EMAIL_OR_PASSWORD: 'That email and password don’t match an account. Check both and try again, or reset your password.',
  EMAIL_NOT_VERIFIED: 'You haven’t confirmed your email yet. Open the link we emailed you, or send a new one.',
  USER_ALREADY_EXISTS: 'An account already uses that email. Sign in instead, or reset your password.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'An account already uses that email. Sign in instead, or reset your password.',
  PASSWORD_TOO_SHORT: 'Use at least 8 characters.',
  INVALID_TOKEN: 'This reset link has run out or was used already. Ask for a new one.',
  INVALID_CODE: 'That code isn’t right. Type the code your authenticator app shows now.',
  INVALID_BACKUP_CODE: 'That backup code isn’t right, or it was used already. Each code works once.',
  OTP_HAS_EXPIRED: 'That code has run out. Type the code your authenticator app shows now.',
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: 'Too many wrong codes. Sign in again to start over.',
  INVALID_TWO_FACTOR_COOKIE: 'This sign-in step has run out. Sign in again.',
  INVITATION_NOT_FOUND: 'This invitation has run out, was cancelled or was used already. Ask the org for a new one.',
  YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION: 'This invitation was sent to a different email address. Sign in with the account that uses that address.',
  EMAIL_VERIFICATION_REQUIRED_BEFORE_ACCEPTING_OR_REJECTING_INVITATION: 'Confirm your email address first, then open the invitation again.',
  AUTH_CANCELLED: 'The passkey sign-in was cancelled or timed out. Try again, or use another way to sign in.',
}

// A Better Auth { code, message, status } error in a sentence that says what
// went wrong and what to do. fallback covers anything unknown.
export function authErrorText(error, fallback) {
  if (!error) return fallback
  if (error.status === 429) return 'Too many tries in a short time. Wait a minute, then try again.'
  return MESSAGES[error.code] || fallback
}

// A request that threw (no network, server down): never the raw error.
export const OFFLINE = 'SC Bridge didn’t answer. Check your connection and try again.'
