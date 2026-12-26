import { parseDate } from '../../lib/dates'

// Pure rules for org settings (/orgs/:slug/settings).

export const DESCRIPTION_MAX = 500
export const LINK_MAX = 200
const SYNC_COOLDOWN_MS = 60 * 60 * 1000

// The links an owner or admin can set, in the order the profile shows them.
export const LINK_FIELDS = [
  { key: 'homepage', label: 'Website', placeholder: 'https://myorg.example.com' },
  { key: 'discord', label: 'Discord invite', placeholder: 'https://discord.gg/invite-code' },
  { key: 'twitch', label: 'Twitch channel', placeholder: 'https://twitch.tv/channel' },
  { key: 'youtube', label: 'YouTube channel', placeholder: 'https://youtube.com/@channel' },
]

const KEYS = ['description', ...LINK_FIELDS.map((f) => f.key)]

export const canManage = (role) => role === 'owner' || role === 'admin'

/** The form's starting values: the org's own, empty where it has none. */
export function formFrom(org) {
  return Object.fromEntries(KEYS.map((k) => [k, org?.[k] ?? '']))
}

/** What Save sends: trimmed, and an emptied field as null (which clears it). */
export function payloadFrom(form) {
  return Object.fromEntries(KEYS.map((k) => [k, form[k]?.trim() || null]))
}

/** Whether the form differs from what the org has. */
export function isChanged(form, org) {
  const now = payloadFrom(form)
  const was = payloadFrom(formFrom(org))
  return KEYS.some((k) => now[k] !== was[k])
}

/** What is wrong with a link, in words, or null. Empty is fine: it clears the link. */
export function linkError(value) {
  const v = (value || '').trim()
  if (!v) return null
  if (!/^https?:\/\//i.test(v)) return 'Start the address with https://'
  try {
    new URL(v)
  } catch {
    return 'This is not a web address.'
  }
  if (v.length > LINK_MAX) return `Keep it under ${LINK_MAX} characters.`
  return null
}

/** Every field's error, keyed by field; empty when the form can be saved. */
export function formErrors(form) {
  const errors = {}
  for (const { key } of LINK_FIELDS) {
    const e = linkError(form[key])
    if (e) errors[key] = e
  }
  if ((form.description || '').length > DESCRIPTION_MAX) errors.description = `Keep it under ${DESCRIPTION_MAX} characters.`
  return errors
}

/** When the next sync from RSI is allowed (a Date), or null when it is allowed now. */
export function nextSyncAt(lastSyncedAt, now = Date.now()) {
  const last = parseDate(lastSyncedAt)
  if (!last) return null
  const next = last.getTime() + SYNC_COOLDOWN_MS
  return next > now ? new Date(next) : null
}
