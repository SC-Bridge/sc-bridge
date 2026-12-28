// Helpers for the changelog page (issue 124; rebuilt in UX overhaul plan 56).
// A category is named in words; the page shows it as a kit Tag.

export const CATEGORY_META = {
  feature: { label: 'New' },
  improvement: { label: 'Improved' },
  fix: { label: 'Fixed' },
}

export function categoryMeta(category) {
  return CATEGORY_META[category] || { label: category || 'Change' }
}

// Group published entries by entry_date, preserving the server's newest-first
// ordering. Returns [{ date, version, entries: [...] }] where version is the
// first non-empty version seen for that date (if any).
export function groupChangelogByDate(entries) {
  const order = []
  const byDate = new Map()
  for (const e of entries || []) {
    const date = e.entry_date
    if (!byDate.has(date)) {
      byDate.set(date, { date, version: e.version || null, entries: [] })
      order.push(date)
    }
    const group = byDate.get(date)
    if (!group.version && e.version) group.version = e.version
    group.entries.push(e)
  }
  return order.map((d) => byDate.get(d))
}
