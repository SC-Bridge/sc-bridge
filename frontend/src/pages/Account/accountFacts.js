import { getProvider } from '../../lib/providers'

// The Account page's tabs, in order. RSI accounts shows only while the
// multiAccount flag is on.
export function accountTabs({ multiAccount = false } = {}) {
  return [
    { id: 'profile', label: 'Profile' },
    { id: 'rsi', label: 'RSI profile' },
    ...(multiAccount ? [{ id: 'rsi-accounts', label: 'RSI accounts' }] : []),
    { id: 'linked', label: 'Linked accounts' },
    { id: 'password', label: 'Password' },
    { id: 'two-factor', label: 'Two-factor' },
    { id: 'passkeys', label: 'Passkeys' },
    { id: 'sessions', label: 'Sessions' },
    { id: 'data', label: 'Data and privacy' },
  ]
}

// The old page jumped to sections by hash (/account#section-rsi); those links
// open the matching tab.
const OLD_HASHES = {
  'section-profile': 'profile',
  'section-rsi': 'rsi',
  'section-rsi-accounts': 'rsi-accounts',
  'section-linked': 'linked',
  'section-password': 'password',
  'section-2fa': 'two-factor',
  'section-passkeys': 'passkeys',
  'section-sessions': 'sessions',
  'section-data': 'data',
}

// Which tab the address opens: ?tab= first, then an old hash, else Profile.
export function tabFromAddress(tabParam, hash, tabs) {
  const ids = tabs.map((t) => t.id)
  if (tabParam && ids.includes(tabParam)) return tabParam
  const fromHash = OLD_HASHES[String(hash || '').replace(/^#/, '')]
  if (fromHash && ids.includes(fromHash)) return fromHash
  return 'profile'
}

export function roleLabel(role) {
  if (role === 'super_admin') return 'Super admin'
  if (role === 'admin') return 'Admin'
  return null
}

// What the RSI profile tab shows.
export function rsiState({ profile, extensionProfile, verification, loading }) {
  if (loading) return 'loading'
  const hasData = !!(profile || extensionProfile)
  const handleChanged = !!(profile?.verified_handle && profile.handle && profile.verified_handle !== profile.handle)
  if (hasData && handleChanged) return 'handle-changed'
  if (hasData && verification?.verified) return 'verified'
  if (verification?.pending) return 'pending'
  if (hasData) return 'unverified'
  return 'none'
}

export function rsiFacts(profile, extensionProfile) {
  const handle = profile?.handle || extensionProfile?.rsi_handle || null
  const name = profile?.display_name || extensionProfile?.rsi_displayname || null
  return {
    handle,
    avatar: profile?.avatar_url || extensionProfile?.avatar_url || null,
    displayName: name && name !== handle ? name : null,
    citizenRecord: profile?.citizen_record || null,
    enlisted: profile?.enlisted_at || extensionProfile?.enlisted_since || null,
    orgs: Array.isArray(profile?.orgs) ? profile.orgs.filter((o) => o?.slug && o?.name) : [],
  }
}

export function verifiedBy(verification) {
  return verification?.source === 'extension' ? 'Verified by the extension' : 'Verified'
}

export function rsiCitizenUrl(handle) {
  return `https://robertsspaceindustries.com/en/citizens/${encodeURIComponent(handle)}`
}

export function rsiOrgUrl(slug) {
  return `https://robertsspaceindustries.com/orgs/${encodeURIComponent(slug)}`
}

// "20 Dec 2026, 11:00 pm" in the player's zone. D1 writes "YYYY-MM-DD HH:MM:SS"
// in UTC with no zone, so that form is read as UTC.
export function formatWhen(value, zone) {
  if (!value) return null
  let text = String(value)
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(text)) text = `${text.replace(' ', 'T')}Z`
  const date = new Date(text)
  if (Number.isNaN(date.getTime())) {
    console.warn('Account: unreadable date', value)
    return null
  }
  try {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
      timeZone: zone || undefined,
      day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
    }).formatToParts(date).map((p) => [p.type, p.value]))
    return `${parts.day} ${parts.month} ${parts.year}, ${parts.hour}:${parts.minute} ${String(parts.dayPeriod).toLowerCase()}`
  } catch {
    console.warn('Account: unknown time zone', zone)
    return null
  }
}

export function providerLabel(id) {
  if (id === 'credential') return 'Password'
  return getProvider(id)?.label || id
}

// The sign-in methods on the account. One method left cannot be unlinked.
export function signInMethods(providers = []) {
  return providers.map((id) => ({
    id,
    label: providerLabel(id),
    isPassword: id === 'credential',
    canUnlink: id !== 'credential' && providers.length >= 2,
  }))
}

// Methods the server offers that are not linked yet; unknown ones are left out.
export function linkableProviders(providers = [], available = []) {
  return available
    .filter((id) => !providers.includes(id))
    .filter((id) => {
      if (getProvider(id)) return true
      console.warn('Account: unknown sign-in provider', id)
      return false
    })
    .map((id) => ({ id, label: providerLabel(id) }))
}

// What deleting the account removes (DELETE /api/account).
export const DELETED_WITH_ACCOUNT = [
  'Your fleet, hangar, pledges, buy-backs and paints',
  'Your RSI profile and RSI accounts',
  'Your loadouts, saved builds, item collection and wishlist',
  'Your localization settings',
  'Your AI keys, analyses and chats',
  'Your character backups',
  'Your settings, org memberships, and your places and ratings in org ops',
]

export const DELETE_WORD = 'DELETE'
