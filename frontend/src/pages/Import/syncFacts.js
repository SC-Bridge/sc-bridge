import { parseDate } from '../../lib/dates'
import { syncAgeDays, describeSyncAge } from '../../lib/syncStaleness'

// Pure rules for the Sync and import page (/sync-import).

// "20 Dec 2026, 11:00 pm" in the player's own time zone, or null when the
// time is missing or unreadable (an unreadable one is logged).
export function syncDate(value) {
  if (!value) return null
  const date = parseDate(value)
  if (!date) {
    console.warn(`Sync and import: unreadable date "${value}", left out`)
    return null
  }
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const time = date.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })
  return `${day}, ${time}`
}

// The headline for the last sync: { when, age } ("20 Dec 2026, 11:00 pm",
// "6 days ago"), or null when there has been no sync to report.
export function lastSyncLine(value, now = Date.now()) {
  const when = syncDate(value)
  if (!when) return null
  return { when, age: describeSyncAge(syncAgeDays(value, now)) }
}

// The counts under the headline, as one sentence: "32 ships, 7 buy-back
// pledges and your RSI profile". Counts of zero are left out.
export function syncedSummary(status) {
  if (!status) return ''
  const parts = []
  const plural = (n, one, many) => `${n.toLocaleString()} ${n === 1 ? one : many}`
  if (status.fleet_count > 0) parts.push(plural(status.fleet_count, 'ship', 'ships'))
  if (status.buyback_count > 0) parts.push(plural(status.buyback_count, 'buy-back pledge', 'buy-back pledges'))
  if (status.has_profile) parts.push('your RSI profile')
  if (parts.length === 0) return ''
  if (parts.length === 1) return parts[0]
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

// "4.2 KB" for a file size in bytes, or null when there is none.
export function fileSize(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return null
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// What a HangarXplor export holds, from its parsed JSON. Throws a message a
// player can act on when the file is not an export.
export function hangarXplorPreview(data) {
  if (!Array.isArray(data)) throw new Error('This file is not a HangarXplor export: it should be a list of ships.')
  const valid = data.filter((d) => d && (d.ship_code || d.name || d.pledge_id))
  if (valid.length === 0) throw new Error('No ships were found in this file.')
  return {
    total: data.length,
    lti: data.filter((d) => d?.lti).length,
    nonLti: data.filter((d) => !d?.lti).length,
    warbond: data.filter((d) => d?.warbond).length,
  }
}

// A character's file name for download: letters, digits, _ and - only.
export function chfFileName(name) {
  return `${String(name || 'character').replace(/[^a-zA-Z0-9_-]/g, '_')}.chf`
}
