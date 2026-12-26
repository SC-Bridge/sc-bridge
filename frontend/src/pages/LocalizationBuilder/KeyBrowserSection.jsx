import { useState, useEffect, useCallback } from 'react'
import { Copy, Check, Pencil, RotateCcw } from 'lucide-react'
import SearchField from '../../ui/SearchField'
import IconButton from '../../ui/IconButton'
import Button from '../../ui/Button'
import TextArea from '../../ui/TextArea'
import Tag from '../../ui/Tag'
import Pagination from '../../ui/Pagination'
import Disclosure from '../../ui/Disclosure'
import FileDrop from '../../ui/FileDrop'
import Dialog from '../../ui/Dialog'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import EmptyState from '../../ui/EmptyState'
import readText from '../../lib/readText'
import { rangeLine, countWord } from './localizationFacts'

const PAGE = 50

async function failMessage(res, fallback) {
  return (await res.json().catch(() => ({}))).error || fallback
}

function KeyRow({ it, editing, busy, copied, draft, setDraft, onCopy, onEdit, onCancel, onSave, onReset }) {
  const custom = it.userOverride !== undefined
  return (
    <li className="rounded-lg border border-line bg-surface-card px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <code data-code className="min-w-0 flex-1 basis-48 break-all font-mono text-sm text-ink">{it.key}</code>
        {custom && <Tag strong>Yours</Tag>}
        <span className="flex shrink-0">
          <IconButton label={copied ? `Copied ${it.key}` : `Copy ${it.key}`} icon={copied ? Check : Copy} onClick={() => onCopy(it.key)} />
          {!editing && <IconButton label={`Edit ${it.key}`} icon={Pencil} onClick={() => onEdit(it)} />}
          {!editing && custom && (
            <IconButton label={`Put ${it.key} back to the game’s text`} icon={RotateCcw} disabled={busy} onClick={() => onReset(it.key)} />
          )}
        </span>
      </div>
      {editing ? (
        <div className="mt-2 space-y-2">
          <TextArea label={`Your text for ${it.key}`} value={draft} onChange={setDraft} rows={2} autoFocus />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => onSave(it.key)} disabled={busy}>{busy ? 'Saving…' : 'Save text'}</Button>
            <Button variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
          </div>
        </div>
      ) : (
        <dl className="mt-1 space-y-1 text-base">
          <div>
            <dt className="sr-only">Game text</dt>
            <dd className="break-words text-ink">{it.value}</dd>
          </div>
          {(it.packs || []).map((p) => (
            <div key={p.name} className="flex flex-wrap gap-x-2">
              <dt className="text-ink-muted">{p.label}:</dt>
              <dd className="break-words text-ink">{p.value}</dd>
            </div>
          ))}
          {custom && (
            <div className="flex flex-wrap gap-x-2">
              <dt className="text-ink-muted">Yours:</dt>
              <dd className="break-words text-ink">{it.userOverride}</dd>
            </div>
          )}
        </dl>
      )}
    </li>
  )
}

// Search the game's localization strings and change any one of them. Edits
// win over everything else and go into the download.
export default function KeyBrowserSection() {
  const [q, setQ] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [offset, setOffset] = useState(0)
  const [reloadToken, setReloadToken] = useState(0)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [message, setMessage] = useState(null)
  const [copied, setCopied] = useState(null)
  const [editingKey, setEditingKey] = useState(null)
  const [draft, setDraft] = useState('')
  const [savingKey, setSavingKey] = useState(null)
  const [importing, setImporting] = useState(false)
  const [confirmingClear, setConfirmingClear] = useState(false)
  const [clearing, setClearing] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedQ(q); setOffset(0) }, 300)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(false)
    const params = new URLSearchParams()
    if (debouncedQ) params.set('q', debouncedQ)
    params.set('offset', String(offset))
    params.set('limit', String(PAGE))
    fetch(`/api/localization/keys?${params}`, { credentials: 'same-origin' })
      .then(async (r) => {
        if (!r.ok) throw new Error(await failMessage(r, 'Search failed'))
        return r.json()
      })
      .then((d) => { if (!cancelled) setData(d) })
      .catch((e) => {
        if (cancelled) return
        console.error('Localization key search failed', e)
        setLoadError(true)
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [debouncedQ, offset, reloadToken])

  const reload = () => setReloadToken((t) => t + 1)

  const copyKey = useCallback((key) => {
    navigator.clipboard?.writeText(key)
    setCopied(key)
    setTimeout(() => setCopied((c) => (c === key ? null : c)), 1200)
  }, [])

  const startEdit = (it) => {
    setEditingKey(it.key)
    setDraft(it.userOverride ?? it.override ?? it.value)
  }
  const cancelEdit = () => { setEditingKey(null); setDraft('') }

  const saveEdit = async (key) => {
    setSavingKey(key)
    setMessage(null)
    try {
      const res = await fetch('/api/localization/override', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value: draft }),
      })
      if (!res.ok) throw new Error(await failMessage(res, `${key} didn’t save. Try again.`))
      setEditingKey(null)
      setMessage({ ok: true, text: `${key} saved.` })
      reload()
    } catch (e) {
      setMessage({ ok: false, text: e.message })
    } finally {
      setSavingKey(null)
    }
  }

  const resetKey = async (key) => {
    setSavingKey(key)
    setMessage(null)
    try {
      const res = await fetch(`/api/localization/override?key=${encodeURIComponent(key)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      if (!res.ok) throw new Error(await failMessage(res, `${key} wasn’t put back. Try again.`))
      if (editingKey === key) setEditingKey(null)
      setMessage({ ok: true, text: `${key} is back to the game’s text.` })
      reload()
    } catch (e) {
      setMessage({ ok: false, text: e.message })
    } finally {
      setSavingKey(null)
    }
  }

  const importFile = async (file) => {
    setImporting(true)
    setMessage(null)
    try {
      const text = await readText(file)
      const res = await fetch('/api/localization/import', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'text/plain' },
        body: text,
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'The import didn’t finish. Try again.')
      setMessage({
        ok: true,
        text: body.imported > 0 ? `Imported ${countWord(body.imported, 'change')}.` : 'Nothing in that file differs from the game’s text.',
      })
      reload()
    } catch (err) {
      setMessage({ ok: false, text: err.message })
    } finally {
      setImporting(false)
    }
  }

  const clearAll = async () => {
    setConfirmingClear(false)
    setClearing(true)
    setMessage(null)
    try {
      const res = await fetch('/api/localization/overrides', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Your changes weren’t cleared. Try again.')
      setMessage({ ok: true, text: `Cleared ${countWord(body.cleared ?? 0, 'change')}.` })
      reload()
    } catch (err) {
      setMessage({ ok: false, text: err.message })
    } finally {
      setClearing(false)
    }
  }

  const total = data?.total ?? 0
  const items = data?.items ?? []
  const mine = data?.userOverrideTotal ?? 0
  const range = rangeLine(offset, PAGE, total)

  let list
  if (loadError) list = <ErrorState title="The strings didn’t load" onRetry={reload} />
  else if (!data && loading) list = <LoadingState label="Loading strings" />
  else if (items.length === 0) {
    list = <EmptyState title="No strings match" description={debouncedQ ? `Nothing matches “${debouncedQ}”. Try part of a name or key.` : undefined} />
  } else {
    list = (
      <ul aria-label="Strings" className="space-y-2">
        {items.map((it) => (
          <KeyRow
            key={it.key}
            it={it}
            editing={editingKey === it.key}
            busy={savingKey === it.key}
            copied={copied === it.key}
            draft={draft}
            setDraft={setDraft}
            onCopy={copyKey}
            onEdit={startEdit}
            onCancel={cancelEdit}
            onSave={saveEdit}
            onReset={resetKey}
          />
        ))}
      </ul>
    )
  }

  return (
    <section aria-labelledby="loc-keys" className="space-y-4">
      <div className="max-w-prose">
        <h2 id="loc-keys" className="font-wide text-lg font-semibold text-ink">Find a string</h2>
        <p className="mt-1 text-base text-ink-muted">
          Search the game’s text{data?.version ? ` (${data.version})` : ''} and change any line. Your changes win over packs and labels, and go into your file.
        </p>
      </div>

      <SearchField label="Search strings by text or key" value={q} onChange={setQ} placeholder="Gladius, item_Name, Repeater" className="max-w-xl" />

      {message && <p role={message.ok ? 'status' : 'alert'} className="text-base text-ink">{message.text}</p>}

      {range && <p className="text-base text-ink-muted">{range}{loading ? ', searching…' : ''}</p>}
      {list}
      <Pagination
        page={Math.floor(offset / PAGE) + 1}
        pageCount={Math.ceil(total / PAGE)}
        onChange={(p) => setOffset((p - 1) * PAGE)}
        label="Pages of strings"
      />

      <Disclosure summary="Import or clear your changes" detail={mine > 0 ? `${countWord(mine, 'change')} of your own` : 'None yet'}>
        <div className="space-y-4">
          <FileDrop
            label="Import an edited global.ini"
            accept=".ini,.txt"
            hint={importing ? 'Importing…' : 'Every line that differs from the game’s text becomes one of your changes.'}
            onFile={importFile}
          />
          <div className="space-y-2">
            <p className="text-base text-ink-muted">Clearing removes every change you made here. Packs and other settings stay.</p>
            <Button variant="secondary" disabled={clearing || mine === 0} onClick={() => setConfirmingClear(true)}>
              {clearing ? 'Clearing…' : 'Clear all your changes'}
            </Button>
          </div>
        </div>
      </Disclosure>

      <Dialog open={confirmingClear} onOpenChange={setConfirmingClear} title="Clear all your changes?">
        <p className="text-base text-ink-muted">
          This removes {countWord(mine, 'change')} you made to single strings. Your packs and other settings stay. It can’t be undone.
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={() => setConfirmingClear(false)}>Keep them</Button>
          <Button onClick={clearAll}>Clear all</Button>
        </div>
      </Dialog>
    </section>
  )
}
