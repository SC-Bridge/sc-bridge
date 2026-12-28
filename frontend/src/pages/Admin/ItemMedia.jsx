import { useState, useEffect, useCallback } from 'react'
import useTimezone from '../../hooks/useTimezone'
import Section from '../Settings/Section'
import Button from '../../ui/Button'
import Segmented from '../../ui/Segmented'
import TextField from '../../ui/TextField'
import Dialog from '../../ui/Dialog'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import { Message, ok, failed } from '../Account/accountParts'
import ConfirmAction from './ConfirmAction'
import { adminRequest } from './adminApi'
import { adminDate } from './adminFacts'

const VIEWS = [{ value: 'entries', label: 'Pictures' }, { value: 'gaps', label: 'Missing pictures' }]

function AddPicture({ item, onClose, onAdded }) {
  const [sourceUrl, setSourceUrl] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const submit = async (e) => {
    e.preventDefault()
    if (!sourceUrl) return
    setBusy(true)
    setResult(null)
    try {
      await adminRequest('/api/admin/item-media', { method: 'POST', body: { title: item.title, source_url: sourceUrl, notes: notes || undefined } })
      onAdded()
    } catch (err) {
      setResult(failed(err, 'The picture wasn’t added.'))
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }} title={`Add a picture for “${item.title}”`} sheetOnPhone>
      <form onSubmit={submit} className="space-y-4">
        <TextField label="Picture link" type="url" required value={sourceUrl} onChange={setSourceUrl} placeholder="https://…" />
        <p className="text-sm text-ink-muted">Cloudflare Images fetches the picture from this link and keeps its own copy.</p>
        <TextField label="Notes (optional)" value={notes} onChange={setNotes} placeholder="RSI store screenshot" />
        <Message result={result} />
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy || !sourceUrl}>{busy ? 'Uploading…' : 'Upload the picture'}</Button>
        </div>
      </form>
    </Dialog>
  )
}

// The item picture library: one picture per pledge item title, used by
// /api/hangar when the extension found no picture for an item. Missing
// pictures lists the titles most often without one.
export default function ItemMedia() {
  const { timezone } = useTimezone()
  const [view, setView] = useState('entries')
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [addFor, setAddFor] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [result, setResult] = useState(null)

  const load = useCallback(async () => {
    setLoadError(false)
    try {
      const [entries, gaps] = await Promise.all([
        adminRequest('/api/admin/item-media'),
        adminRequest('/api/admin/item-media/gap-titles'),
      ])
      setData({ entries: entries.items || [], gaps: gaps.titles || [] })
    } catch {
      setLoadError(true)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const remove = async () => {
    const entry = deleteTarget
    setDeleteTarget(null)
    setResult(null)
    try {
      await adminRequest(`/api/admin/item-media/${entry.id}`, { method: 'DELETE' })
      setData((d) => ({ ...d, entries: d.entries.filter((e) => e.id !== entry.id) }))
      setResult(ok(`Removed the picture for ${entry.title}.`))
    } catch (err) {
      setResult(failed(err, `Unable to remove the picture for ${entry.title}.`))
    }
  }

  let body
  if (loadError) body = <ErrorState title="Unable to load the item pictures" onRetry={load} />
  else if (!data) body = <LoadingState label="Loading the item pictures" />
  else if (view === 'entries') {
    body = data.entries.length === 0 ? (
      <EmptyState title="No item pictures yet" description="Missing pictures lists the items that need one most." />
    ) : (
      <ul aria-label="Item pictures" className="divide-y divide-line">
        {data.entries.map((e) => {
          const uploaded = adminDate(e.uploaded_at, timezone)
          return (
            <li key={e.id} className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center">
              <div className="h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-surface-raised">
                <img src={e.cf_image_url} alt="" className="h-full w-full object-cover" onError={(ev) => { ev.currentTarget.style.display = 'none' }} />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="break-words text-base font-semibold text-ink">{e.title}</p>
                <p className="text-sm text-ink-muted">
                  {[`Used by ${Number(e.reference_count || 0).toLocaleString('en-US')} items`, uploaded && `added ${uploaded}`].filter(Boolean).join(', ')}
                </p>
              </div>
              <Button variant="secondary" onClick={() => setDeleteTarget(e)}>Remove<span className="sr-only"> the picture for {e.title}</span></Button>
            </li>
          )
        })}
      </ul>
    )
  } else {
    body = data.gaps.length === 0 ? (
      <EmptyState title="No missing pictures" description="Every item the extension found no picture for has one here." />
    ) : (
      <ul aria-label="Items missing a picture" className="divide-y divide-line">
        {data.gaps.map((g, i) => (
          <li key={`${g.title}-${i}`} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="break-words text-base font-semibold text-ink">{g.title}</p>
              <p className="text-sm text-ink-muted">
                {[g.kind, `missing on ${Number(g.missing_count || 0).toLocaleString('en-US')} items`].filter(Boolean).join(', ')}
              </p>
            </div>
            <Button variant="secondary" onClick={() => setAddFor(g)}>Add a picture<span className="sr-only"> for {g.title}</span></Button>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <Section
      id="admin-item-media"
      title="Item picture library"
      description="One picture per pledge item name, shown in hangars when the extension found none."
    >
      <Segmented
        label="Show"
        value={view}
        onChange={setView}
        options={VIEWS.map((v) => ({ ...v, label: data ? `${v.label} (${(v.value === 'entries' ? data.entries : data.gaps).length})` : v.label }))}
      />
      <Message result={result} />
      {body}
      {addFor && (
        <AddPicture item={addFor} onClose={() => setAddFor(null)} onAdded={() => { setAddFor(null); load() }} />
      )}
      <ConfirmAction
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null) }}
        title={deleteTarget ? `Remove the picture for ${deleteTarget.title}?` : ''}
        confirmLabel="Remove the picture"
        onConfirm={remove}
      >
        {deleteTarget && <p>Hangars show the empty placeholder for every item named {deleteTarget.title} until a new picture is added.</p>}
      </ConfirmAction>
    </Section>
  )
}
