import { useEffect, useState } from 'react'
import Disclosure from '../../ui/Disclosure'
import Segmented from '../../ui/Segmented'
import Button from '../../ui/Button'
import { diffCounts } from './localizationFacts'

const FIRST = 100

// "What's changed in <version>": strings added, removed and changed since the
// previous LIVE patch (/api/localization/diff). Opens by itself the first time
// a player sees a patch's changes, then stays closed until they open it.
// Renders nothing when there is no earlier patch to compare with (a 404 is
// the usual answer) or nothing changed.
export default function WhatsChangedBanner() {
  const [diff, setDiff] = useState(null)
  const [firstView, setFirstView] = useState(false)
  const [view, setView] = useState('changed')
  const [all, setAll] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch('/api/localization/diff', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d?.to) return
        const seenKey = `scbridge:localization-diff-seen:${d.to}`
        const unseen = !localStorage.getItem(seenKey)
        if (unseen) localStorage.setItem(seenKey, '1')
        setFirstView(unseen)
        setDiff(d)
      })
      .catch((e) => console.warn('Localization diff did not load', e))
    return () => { cancelled = true }
  }, [])

  if (!diff) return null
  const total = diff.added_count + diff.removed_count + diff.changed_count
  if (total === 0) return null

  const choose = (v) => { setView(v); setAll(false) }
  const items = view === 'changed' ? diff.changed : view === 'added' ? diff.added : diff.removed
  const shown = all ? items : items.slice(0, FIRST)

  return (
    <Disclosure
      summary={`What’s changed in ${diff.to}`}
      detail={`${diffCounts(diff)} since ${diff.from}`}
      defaultOpen={firstView}
    >
      <div className="space-y-3">
        <p className="text-base text-ink-muted">Your settings still work. Download your file again to get the new strings.</p>
        <Segmented
          label="Show"
          value={view}
          onChange={choose}
          options={[
            { value: 'changed', label: `Changed ${diff.changed_count.toLocaleString('en-GB')}` },
            { value: 'added', label: `Added ${diff.added_count.toLocaleString('en-GB')}` },
            { value: 'removed', label: `Removed ${diff.removed_count.toLocaleString('en-GB')}` },
          ]}
        />
        {items.length === 0 ? (
          <p className="text-base text-ink-muted">None.</p>
        ) : (
          <ul className="space-y-2">
            {shown.map((it) => (view === 'changed' ? (
              <li key={it.key} className="rounded-lg border border-line px-3 py-2">
                <code data-code className="break-all font-mono text-sm text-ink-muted">{it.key}</code>
                <p className="break-words text-base text-ink-muted">Was: {it.oldValue}</p>
                <p className="break-words text-base text-ink">Now: {it.newValue}</p>
              </li>
            ) : (
              <li key={it}><code data-code className="break-all font-mono text-sm text-ink">{it}</code></li>
            )))}
          </ul>
        )}
        {!all && items.length > FIRST && (
          <Button variant="secondary" onClick={() => setAll(true)}>Show all {items.length.toLocaleString('en-GB')}</Button>
        )}
        {view === 'changed' && diff.placeholder_changed_count > 0 && (
          <p className="text-base text-ink-muted">
            +{diff.placeholder_changed_count.toLocaleString('en-GB')} placeholder housekeeping changes: unfinished game strings marked PLACEHOLDER that only gained an item tag.
          </p>
        )}
      </div>
    </Disclosure>
  )
}
