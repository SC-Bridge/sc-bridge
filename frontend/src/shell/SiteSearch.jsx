import { forwardRef, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import * as RadixDialog from '@radix-ui/react-dialog'
import { MapPin, Package, Rocket, ScrollText, Search } from 'lucide-react'
import { useSiteSearch } from '../hooks/useAPI'
import { renderUrl } from '../lib/renders'
import SearchField from '../ui/SearchField'
import IconButton from '../ui/IconButton'
import ErrorState from '../ui/ErrorState'
import OverlayHeader from '../ui/OverlayHeader'
import { overlayScrim } from '../ui/overlayScrim'
import { focusRing } from '../ui/focusRing'

// Search in the top bar (UX overhaul plan 14, design §5). The box asks the
// search API once the player pauses typing and lists ships, items, locations
// and missions, grouped by kind. Keyboard: the arrow keys move through the
// results, Enter opens the highlighted one (the first by default), Escape
// closes the results. From lg up the box sits in the top bar; below lg a
// Search button opens the same search full screen on phones.

export const SEARCH_DELAY_MS = 250

const KINDS = [
  { key: 'ships', label: 'Ships', icon: Rocket, list: { label: 'Ship Database', to: '/ships' } },
  { key: 'items', label: 'Items', icon: Package, list: { label: 'Item Finder', to: '/loot' } },
  { key: 'locations', label: 'Locations', icon: MapPin, list: { label: 'Locations', to: '/poi' } },
  { key: 'missions', label: 'Missions', icon: ScrollText, list: { label: 'Missions', to: '/missions' } },
]

const LABEL = 'Search SC Bridge'

function useDebounced(value, ms) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return settled
}

// The groups to show: kinds with results, each entry with a name and a link.
// An entry missing either cannot be shown or opened; it is left out and logged.
function groupsFrom(data) {
  if (!data) return []
  return KINDS.map((kind) => ({
    ...kind,
    entries: (data[kind.key] ?? []).filter((e) => {
      if (e?.name && e?.href) return true
      console.warn('Search: left out a result without a name or link', e)
      return false
    }),
  })).filter((g) => g.entries.length > 0)
}

// State and keyboard handling shared by the top-bar box and the search sheet.
function useSearchBox(onDone) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const settled = useDebounced(query, SEARCH_DELAY_MS)
  const ready = settled.trim().length >= 2 && query.trim().length >= 2
  const { data, loading, error, refetch } = useSiteSearch(ready ? settled : '')

  const groups = useMemo(() => groupsFrom(data), [data])
  const flat = useMemo(() => groups.flatMap((g) => g.entries), [groups])
  useEffect(() => setActive(0), [flat])

  function choose(entry) {
    navigate(entry.href)
    setQuery('')
    onDone?.()
  }

  // Returns true when it handled the key.
  function onKey(e) {
    if (!ready || flat.length === 0) return false
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((i) => Math.min(flat.length - 1, Math.max(0, i + step)))
      return true
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      choose(flat[active] ?? flat[0])
      return true
    }
    return false
  }

  return { query, setQuery, settled, ready, data, loading, error, refetch, groups, flat, active, setActive, choose, onKey }
}

function ResultIcon({ entry, icon: Icon }) {
  const src = renderUrl(entry.render, 512)
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-surface-floor">
      {src
        ? <img src={src} alt="" loading="lazy" className="h-10 w-10 object-contain" />
        : <Icon aria-hidden="true" className="h-5 w-5 text-ink-muted" />}
    </span>
  )
}

// What goes under the box: the results, or why there are none.
function SearchResults({ box, listId, optionId }) {
  if (box.error) {
    return (
      <ErrorState
        title="Search is unavailable"
        description="The rest of SC Bridge still works. Try again in a moment."
        onRetry={box.refetch}
        className="py-6"
      />
    )
  }
  if (!box.data) {
    return box.loading
      ? <p role="status" className="px-3 py-4 text-sm text-ink-muted">Searching…</p>
      : null
  }
  if (box.groups.length === 0) {
    return (
      <div className="space-y-2 px-3 py-4">
        <p className="text-base text-ink">Nothing matches “{box.settled.trim()}”</p>
        <p className="text-sm text-ink-muted">Check the spelling, or browse a list:</p>
        <ul className="flex flex-wrap gap-2">
          {KINDS.map(({ key, list }) => (
            <li key={key}>
              <Link to={list.to} className={`inline-flex min-h-11 items-center rounded-lg border border-line px-3 text-sm text-ink hover:bg-surface-raised ${focusRing}`}>
                {list.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  let index = -1
  return (
    <ul role="listbox" id={listId} aria-label="Search results" className="space-y-3">
      {box.groups.map((group) => (
        <li key={group.key}>
          <ul role="group" aria-label={group.label} className="space-y-1">
            <li role="presentation" aria-hidden="true" className="px-2 pt-1 text-sm font-medium text-ink-muted">{group.label}</li>
            {group.entries.map((entry) => {
              index += 1
              const i = index
              const selected = i === box.active
              return (
                <li
                  key={entry.href}
                  id={optionId(i)}
                  role="option"
                  aria-selected={selected}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseMove={() => box.setActive(i)}
                  onClick={() => box.choose(entry)}
                  className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 ${selected ? 'bg-surface-raised' : ''}`}
                >
                  <ResultIcon entry={entry} icon={group.icon} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-ink">{entry.name}</span>
                    {entry.subtitle && <span className="block truncate text-sm text-ink-muted">{entry.subtitle}</span>}
                  </span>
                </li>
              )
            })}
          </ul>
        </li>
      ))}
    </ul>
  )
}

function useIds() {
  const base = useId()
  return { listId: `${base}-results`, optionId: (i) => `${base}-option-${i}` }
}

// A search box whose results drop down below it. kind names it for tests and
// styles; outer, field and panel place it.
function SearchBox({ kind, outer, field, panel, label = LABEL }) {
  const box = useSearchBox()
  const { listId, optionId } = useIds()
  const [focused, setFocused] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const open = focused && !dismissed && box.ready

  return (
    <div
      data-search={kind}
      className={`relative ${outer}`}
      onFocus={() => setFocused(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false) }}
    >
      <SearchField
        label={label}
        placeholder="Search ships, items, places"
        value={box.query}
        onChange={(v) => { box.setQuery(v); setDismissed(false) }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && open) {
            e.preventDefault()
            setDismissed(true)
            return
          }
          if (dismissed && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) setDismissed(false)
          if (box.onKey(e)) setDismissed(e.key === 'Enter')
        }}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && box.flat.length > 0 ? optionId(box.active) : undefined}
        className={field}
      />
      {open && (
        <div
          data-testid="search-panel"
          className={`absolute top-full z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-xl border border-line bg-surface-card p-2 shadow-xl ${panel}`}
        >
          <SearchResults box={box} listId={listId} optionId={optionId} />
        </div>
      )}
    </div>
  )
}

// The box in the top bar, from lg up. Its results drop down below it.
export function InlineSearch() {
  return <SearchBox kind="inline" outer="hidden lg:block" field="w-72" panel="right-0 w-[28rem]" />
}

// The same search on a page (the not-found page), at every width.
export function PageSearch({ label = LABEL, className = '' }) {
  return <SearchBox kind="page" label={label} outer={className} field="w-full" panel="inset-x-0" />
}

// Below lg: a Search button that opens the search full screen on phones and
// as a panel near the top of the screen from md up.
export function SearchDialog({ className = '' }) {
  const [open, setOpen] = useState(false)
  return (
    <RadixDialog.Root open={open} onOpenChange={setOpen}>
      <RadixDialog.Trigger asChild>
        <IconButton label="Search" icon={Search} className={className} />
      </RadixDialog.Trigger>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={overlayScrim} />
        {open && <SearchSheet onDone={() => setOpen(false)} />}
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}

// Radix's Portal gives its child a ref (for the closing animation), so the
// sheet passes it on to the dialog content.
const SearchSheet = forwardRef(function SearchSheet({ onDone }, ref) {
  const box = useSearchBox(onDone)
  const { listId, optionId } = useIds()
  const input = useRef(null)
  const showing = box.ready

  return (
    <RadixDialog.Content
      ref={ref}
      aria-describedby={undefined}
      onOpenAutoFocus={(e) => { e.preventDefault(); input.current?.focus() }}
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-surface-card p-4 text-ink focus:outline-none md:inset-x-0 md:top-20 md:bottom-auto md:mx-auto md:max-h-[80vh] md:w-full md:max-w-xl md:rounded-xl md:border md:border-line md:p-6 md:shadow-xl motion-safe:data-[state=open]:animate-fade-in"
    >
      <OverlayHeader title="Search" />
      <SearchField
        ref={input}
        label={LABEL}
        placeholder="Search ships, items, places"
        value={box.query}
        onChange={box.setQuery}
        onKeyDown={(e) => { box.onKey(e) }}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showing && box.flat.length > 0}
        aria-controls={showing ? listId : undefined}
        aria-activedescendant={showing && box.flat.length > 0 ? optionId(box.active) : undefined}
      />
      {showing && (
        <div data-testid="search-panel" className="mt-4">
          <SearchResults box={box} listId={listId} optionId={optionId} />
        </div>
      )}
    </RadixDialog.Content>
  )
})
