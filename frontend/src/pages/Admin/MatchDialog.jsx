import { useState, useEffect, useCallback } from 'react'
import Dialog from '../../ui/Dialog'
import Button from '../../ui/Button'
import Pill from '../../ui/Pill'
import SearchField from '../../ui/SearchField'
import Tag from '../../ui/Tag'
import { Message, failed } from '../Account/accountParts'
import { adminRequest } from './adminApi'
import { MATCH_KINDS, defaultMatchKind, matchKindLabel, matchQuery } from './adminFacts'

// Link a captured picture to the game item it shows: a paint, an FPS weapon,
// armour piece or helmet, or a ship component. Linked captures drop out of the
// list of pictures to sort. capture: { id, title, kind, currentKind }.
export default function MatchDialog({ capture, onClose, onMatched }) {
  const [kind, setKind] = useState(capture.currentKind || defaultMatchKind(capture.kind))
  const [query, setQuery] = useState(matchQuery(capture.title))
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const search = useCallback(async (q, k) => {
    if (!q.trim()) { setResults([]); return }
    setSearching(true)
    setResult(null)
    try {
      const data = await adminRequest(`/api/admin/match-search?kind=${encodeURIComponent(k)}&q=${encodeURIComponent(q.trim())}`)
      setResults(data.results || [])
    } catch (err) {
      setResults([])
      setResult(failed(err, 'The search failed.'))
    } finally {
      setSearching(false)
    }
  }, [])

  useEffect(() => {
    const t = setTimeout(() => search(query, kind), 250)
    return () => clearTimeout(t)
  }, [query, kind, search])

  const link = async (body) => {
    setBusy(true)
    setResult(null)
    try {
      await adminRequest(`/api/admin/image-captures/${capture.id}/match`, { method: 'PATCH', body })
      onMatched()
    } catch (err) {
      setResult(failed(err, 'The match wasn’t saved.'))
      setBusy(false)
    }
  }

  let list
  if (searching) list = <p role="status" className="text-base text-ink-muted">Searching…</p>
  else if (!query.trim()) list = <p className="text-base text-ink-muted">Type a name to search.</p>
  else if (results.length === 0) list = <p className="text-base text-ink-muted">No {matchKindLabel(kind).toLowerCase()} matches “{query.trim()}”.</p>
  else {
    list = (
      <ul aria-label="Matches" className="divide-y divide-line">
        {results.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              disabled={busy}
              onClick={() => link({ kind, id: r.id })}
              className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-3 text-left hover:bg-surface-raised disabled:opacity-50"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-base text-ink">{r.name}</span>
                <span className="block break-words text-sm text-ink-muted">
                  <span data-code className="font-mono">{r.class_name}</span>{r.vehicle_names ? `, ${r.vehicle_names}` : ''}
                </span>
              </span>
              <Tag>{r.has_image ? 'Has a picture' : 'No picture'}</Tag>
            </button>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => { if (!open && !busy) onClose() }}
      title={`Match “${capture.title}”`}
      description="Search the game’s items and choose the one the picture shows."
      wide
      sheetOnPhone
    >
      <div className="space-y-4">
        <div role="group" aria-label="Kind of item" className="flex flex-wrap gap-2">
          {MATCH_KINDS.map((k) => (
            <Pill key={k.value} selected={kind === k.value} onClick={() => setKind(k.value)}>{k.label}</Pill>
          ))}
        </div>
        <SearchField label="Search by name, class name or slug" value={query} onChange={setQuery} />
        <div className="max-h-96 overflow-y-auto">{list}</div>
        <Message result={result} />
        <div className="flex flex-wrap justify-between gap-3">
          <Button variant="secondary" disabled={busy} onClick={() => link({ kind: null, id: null })}>Clear the match</Button>
          <Button variant="secondary" disabled={busy} onClick={onClose}>Close</Button>
        </div>
      </div>
    </Dialog>
  )
}
