// Next index for arrow, Home and End keys in a roving-tabindex group
// (WAI-ARIA tabs and radio group). Returns null for any other key.
export function nextIndex(key, index, count, keys) {
  if (keys.prev.includes(key)) return (index - 1 + count) % count
  if (keys.next.includes(key)) return (index + 1) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}
