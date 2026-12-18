// Filters kept in the address (UX overhaul plans 30 and 31). defaults: { key: value };
// a filter at its default ('' or 'all') is left out of the address. Typing
// replaces the history entry; a choice adds one.
import { useSearchParams } from 'react-router-dom'

export default function useAddressFilters(defaults) {
  const [params, setParams] = useSearchParams()
  const values = Object.fromEntries(Object.entries(defaults).map(([k, d]) => [k, params.get(k) || d]))
  function set(changes, { replace = false } = {}) {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(changes)) {
        if (v === null || v === '' || v === 'all' || v === defaults[k]) next.delete(k)
        else next.set(k, v)
      }
      return next
    }, { replace })
  }
  const activeCount = Object.keys(defaults).filter((k) => k !== 'q' && values[k] !== defaults[k]).length
  return { values, set, activeCount }
}
