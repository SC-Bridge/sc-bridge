// Pure rules for the footer's pages and the not-found page (UX overhaul plan 56).

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December']

// A changelog date (YYYY-MM-DD) as "6 June 2026", read as a calendar date so
// the device's time zone cannot move it. Anything else returns null.
export function changelogDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '')
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null
  return `${d} ${MONTHS[mo - 1]} ${y}`
}

// Changelog entries that can be shown: a title is needed. The rest are left
// out and logged.
export function showableEntries(entries) {
  return (entries ?? []).filter((e) => {
    if (e?.title) return true
    console.warn('Changelog: left out an entry without a title', e)
    return false
  })
}

// The heading for a day of changes: its date, or "Undated" (never the raw value).
export function groupHeading(group) {
  return changelogDate(group.date) ?? 'Undated'
}
