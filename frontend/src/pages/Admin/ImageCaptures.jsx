import { useState, useEffect, useCallback } from 'react'
import Section from '../Settings/Section'
import Button from '../../ui/Button'
import Pill from '../../ui/Pill'
import Checkbox from '../../ui/Checkbox'
import Tag from '../../ui/Tag'
import Dialog from '../../ui/Dialog'
import Pagination from '../../ui/Pagination'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import { Message, ok, failed } from '../Account/accountParts'
import ConfirmAction from './ConfirmAction'
import MatchDialog from './MatchDialog'
import { adminRequest } from './adminApi'
import { captureFacts, matchKindLabel, rsiLargeUrl } from './adminFacts'

const PAGE_SIZE = 50

function CaptureRow({ cap, onPreview, onMatch, onPromote, onIgnore }) {
  const { matched, onCdn, isNew } = captureFacts(cap)
  const title = cap.title || 'Untitled'
  return (
    <li className="flex flex-col gap-4 py-4 md:flex-row md:items-center">
      <button
        type="button"
        onClick={() => onPreview(cap)}
        className="h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-surface-raised"
      >
        <img src={cap.url} alt="" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none' }} />
        <span className="sr-only">Show {title} larger</span>
      </button>
      <div className="min-w-0 flex-1 space-y-2">
        <p className="break-words text-base font-semibold text-ink">{title}</p>
        {cap.vehicle_slug && <p data-code className="font-mono text-sm text-ink-muted">{cap.vehicle_slug}</p>}
        <div className="flex flex-wrap gap-2">
          {cap.kind && <Tag>{cap.kind}</Tag>}
          <Tag>{matched ? 'Linked in the database' : 'Not linked'}</Tag>
          <Tag>{onCdn ? 'On our image host' : 'Not on our image host'}</Tag>
          {isNew && <Tag strong>New</Tag>}
          <Tag>Seen {cap.seen_count ?? 0} {cap.seen_count === 1 ? 'time' : 'times'}</Tag>
        </div>
        <p className="text-sm text-ink-muted">
          {cap.matched_kind ? `Matched to ${matchKindLabel(cap.matched_kind).toLowerCase()} ${cap.matched_name || `number ${cap.matched_id}`}` : 'No item matched yet'}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => onMatch(cap)}>
          {cap.matched_kind ? 'Change the match' : 'Pick a match'}<span className="sr-only"> for {title}</span>
        </Button>
        <Button variant="secondary" onClick={() => onPromote(cap)}>Promote<span className="sr-only"> {title}</span></Button>
        <Button variant="secondary" onClick={() => onIgnore(cap)}>Ignore<span className="sr-only"> {title}</span></Button>
      </div>
    </li>
  )
}

// Pictures the RSI hangar sync captured. By default only those we have no
// picture for elsewhere (a linked ship, a matched paint or an item media
// entry). Promote uploads one to Cloudflare Images; Ignore discards it.
export default function ImageCaptures() {
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [page, setPage] = useState(1)
  const [kind, setKind] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [preview, setPreview] = useState(null)
  const [pending, setPending] = useState(null) // { type: 'promote' | 'ignore', cap }
  const [matchFor, setMatchFor] = useState(null)
  const [result, setResult] = useState(null)

  const load = useCallback(async () => {
    setLoadError(false)
    try {
      const params = new URLSearchParams({ page: String(page), promoted: '0' })
      if (kind) params.set('kind', kind)
      if (showAll) params.set('show_all', '1')
      const d = await adminRequest(`/api/admin/image-captures?${params}`)
      setData({ captures: d.captures || [], total: d.total || 0, kinds: d.kinds || [] })
    } catch {
      setLoadError(true)
    }
  }, [page, kind, showAll])

  useEffect(() => { load() }, [load])

  const drop = (id) => setData((d) => ({ ...d, captures: d.captures.filter((c) => c.id !== id), total: d.total - 1 }))

  const confirm = async () => {
    const { type, cap } = pending
    setPending(null)
    setResult(null)
    const title = cap.title || 'the picture'
    try {
      if (type === 'promote') await adminRequest(`/api/admin/image-captures/${cap.id}/promote`, { method: 'POST' })
      else await adminRequest(`/api/admin/image-captures/${cap.id}`, { method: 'DELETE' })
      drop(cap.id)
      setResult(ok(type === 'promote' ? `Promoted ${title}.` : `Discarded ${title}.`))
    } catch (err) {
      setResult(failed(err, type === 'promote' ? `Unable to promote ${title}.` : `Unable to discard ${title}.`))
    }
  }

  const choose = (next) => { setKind(next); setPage(1) }

  let body
  if (loadError) body = <ErrorState title="Unable to load the captured pictures" onRetry={load} />
  else if (!data) body = <LoadingState label="Loading the captured pictures" />
  else {
    body = (
      <>
        <div role="group" aria-label="Kind of item" className="flex flex-wrap gap-2">
          <Pill selected={!kind} onClick={() => choose('')}>All</Pill>
          {data.kinds.map((k) => (
            <Pill key={k.kind || 'unknown'} selected={kind === k.kind} onClick={() => choose(k.kind)}>
              {k.kind || 'Not known'} ({k.cnt})
            </Pill>
          ))}
        </div>
        <Checkbox label="Show pictures we already have" checked={showAll} onChange={(v) => { setShowAll(v); setPage(1) }} />
        <Message result={result} />
        {data.captures.length === 0 ? (
          <EmptyState title="No pictures to sort" description="New ones appear after the next hangar sync." />
        ) : (
          <ul aria-label="Captured pictures" className="divide-y divide-line">
            {data.captures.map((cap) => (
              <CaptureRow
                key={cap.id}
                cap={cap}
                onPreview={(c) => setPreview(c)}
                onMatch={(c) => setMatchFor({ id: c.id, title: c.title, kind: c.kind, currentKind: c.matched_kind || null })}
                onPromote={(c) => setPending({ type: 'promote', cap: c })}
                onIgnore={(c) => setPending({ type: 'ignore', cap: c })}
              />
            ))}
          </ul>
        )}
        <Pagination page={page} pageCount={Math.ceil(data.total / PAGE_SIZE)} onChange={setPage} label="Pages of captured pictures" />
      </>
    )
  }

  const pendingTitle = pending?.cap.title || 'this picture'
  return (
    <Section
      id="admin-captures"
      title={data ? `Captured pictures (${data.total.toLocaleString('en-US')})` : 'Captured pictures'}
      description="Pictures the hangar sync found on RSI. Match each to its item, then promote it to our image host or ignore it."
    >
      {body}
      {preview && (
        <Dialog open onOpenChange={(open) => { if (!open) setPreview(null) }} title={preview.title || 'Captured picture'} wide>
          <img src={rsiLargeUrl(preview.url) || preview.url} alt={preview.title || ''} className="mx-auto max-h-[70vh] rounded-lg" />
        </Dialog>
      )}
      <ConfirmAction
        open={!!pending}
        onOpenChange={(open) => { if (!open) setPending(null) }}
        title={pending?.type === 'promote' ? `Promote ${pendingTitle}?` : `Discard ${pendingTitle}?`}
        confirmLabel={pending?.type === 'promote' ? 'Promote' : 'Discard'}
        onConfirm={confirm}
      >
        <p>
          {pending?.type === 'promote'
            ? `${pendingTitle} is uploaded to Cloudflare Images and marked promoted. It counts against the Cloudflare Images allowance and is hard to undo.`
            : `${pendingTitle} is removed from this list. The next hangar sync can capture it again if it is still in RSI’s store.`}
        </p>
      </ConfirmAction>
      {matchFor && (
        <MatchDialog capture={matchFor} onClose={() => setMatchFor(null)} onMatched={() => { setMatchFor(null); load() }} />
      )}
    </Section>
  )
}
