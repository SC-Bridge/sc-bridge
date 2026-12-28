import { useState, useEffect, useCallback } from 'react'
import Section from '../Settings/Section'
import Button from '../../ui/Button'
import TextField from '../../ui/TextField'
import TextArea from '../../ui/TextArea'
import FileDrop from '../../ui/FileDrop'
import Tag from '../../ui/Tag'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import readText from '../../lib/readText'
import { Message, ok, failed } from '../Account/accountParts'
import ConfirmAction from './ConfirmAction'
import { adminRequest } from './adminApi'
import { iniKeyCount } from './adminFacts'

const PACK = (name) => `/api/admin/localization/overlay-pack/${encodeURIComponent(name)}`
const EMPTY_FORM = { name: '', label: '', description: '', version_code: '', content: '' }

function BaseFile() {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const ingest = async () => {
    setBusy(true)
    setResult(null)
    try {
      const body = await adminRequest('/api/admin/localization/ingest', { method: 'POST' })
      const delta = body.delta >= 0 ? `+${body.delta}` : String(body.delta)
      setResult(ok(body.status === 'ingested'
        ? `Refreshed ${body.versionCode} from ${body.source}: ${body.keyCount} keys (${delta}).`
        : `Not refreshed (${body.status}): ${body.reason}`))
    } catch (err) {
      setResult(failed(err, 'Unable to refresh the base file.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section
      id="admin-base-file"
      title="Localization base file"
      description="The game’s own global.ini for the default version, from the community sources. It refreshes every hour on the live site; refresh it here to test or to force it."
    >
      <Button variant="secondary" disabled={busy} onClick={ingest}>{busy ? 'Refreshing…' : 'Refresh the base file now'}</Button>
      <Message result={result} />
    </Section>
  )
}

function UploadPack({ onUploaded }) {
  const [form, setForm] = useState(EMPTY_FORM)
  const [fileName, setFileName] = useState(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))

  const onFile = async (file) => {
    try {
      const content = await readText(file)
      setForm((f) => ({ ...f, content }))
      setFileName(file.name)
    } catch (err) {
      setResult(failed(err, 'The file could not be read.'))
    }
  }

  const upload = async () => {
    if (!form.name || !form.label || !form.version_code || form.content.length < 10) {
      setResult(failed(null, 'A name, label, version and the pack’s lines are needed.'))
      return
    }
    setBusy(true)
    setResult(null)
    try {
      const params = new URLSearchParams({ name: form.name, label: form.label, version_code: form.version_code })
      if (form.description) params.set('description', form.description)
      const res = await fetch(`/api/admin/localization/overlay-pack?${params}`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'text/plain' },
        body: form.content,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'The upload failed.')
      setResult(ok(`Saved ${form.name}: ${data.keyCount} keys, ${data.sizeKB} KB.`))
      setForm({ ...EMPTY_FORM, version_code: form.version_code })
      setFileName(null)
      onUploaded()
    } catch (err) {
      setResult(failed(err, 'The upload failed.'))
    } finally {
      setBusy(false)
    }
  }

  const keys = iniKeyCount(form.content)
  return (
    <Section id="admin-upload-pack" title="Upload or replace a pack" description="A pack with the same name replaces the one already stored.">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Name (a–z, 0–9 and hyphens)" value={form.name} onChange={set('name')} placeholder="starstrings" />
        <TextField label="Label" value={form.label} onChange={set('label')} placeholder="MrKraken StarStrings" />
        <TextField label="Game version" value={form.version_code} onChange={set('version_code')} placeholder="4.10.3-live" />
        <TextField label="Description (optional)" value={form.description} onChange={set('description')} />
      </div>
      <FileDrop label="Load a .ini file" accept=".ini,.txt" fileName={fileName} onFile={onFile} />
      <TextArea label={`Or paste the lines (${keys.toLocaleString('en-US')} key${keys === 1 ? '' : 's'})`} value={form.content} onChange={set('content')} rows={6} placeholder="key=value" />
      <Button disabled={busy} onClick={upload}>{busy ? 'Uploading…' : 'Upload the pack'}</Button>
      <Message result={result} />
    </Section>
  )
}

function PackRow({ pack, busy, onToggle, onSave, onDelete }) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(null)

  const startEdit = () => {
    setForm({ label: pack.label || '', description: pack.description || '', sort_order: String(pack.sort_order ?? 0) })
    setEditing(true)
  }
  const save = async () => {
    if (await onSave(pack, form)) setEditing(false)
  }

  if (editing) {
    return (
      <li className="space-y-4 py-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Label" value={form.label} onChange={(v) => setForm((f) => ({ ...f, label: v }))} />
          <TextField label="Description" value={form.description} onChange={(v) => setForm((f) => ({ ...f, description: v }))} />
          <TextField label="Order" type="number" inputMode="numeric" value={form.sort_order} onChange={(v) => setForm((f) => ({ ...f, sort_order: v }))} />
        </div>
        <div className="flex flex-wrap gap-3">
          <Button disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save changes'}</Button>
          <Button variant="secondary" disabled={busy} onClick={() => setEditing(false)}>Cancel</Button>
        </div>
      </li>
    )
  }

  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-base font-semibold text-ink">{pack.label}</span>
          <span data-code className="font-mono text-sm text-ink-muted">{pack.name}</span>
          <Tag strong={!!pack.is_active}>{pack.is_active ? 'On' : 'Off'}</Tag>
        </div>
        <p className="text-sm text-ink-muted">
          {[pack.version_code, pack.key_count != null && `${Number(pack.key_count).toLocaleString('en-US')} keys`, `order ${pack.sort_order ?? 0}`].filter(Boolean).join(', ')}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={busy} onClick={startEdit}>Edit<span className="sr-only"> {pack.label}</span></Button>
        <Button variant="secondary" disabled={busy} onClick={() => onToggle(pack)}>
          {pack.is_active ? 'Turn off' : 'Turn on'}<span className="sr-only"> {pack.label}</span>
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => onDelete(pack)}>Delete<span className="sr-only"> {pack.label}</span></Button>
      </div>
    </li>
  )
}

// Community localization packs (UX overhaul plan 57): upload or replace
// (PUT), turn on or off and edit (PATCH), delete (DELETE).
export default function AdminPacks() {
  const [packs, setPacks] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [busyName, setBusyName] = useState(null)
  const [result, setResult] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)

  const load = useCallback(async () => {
    setLoadError(false)
    try {
      const data = await adminRequest('/api/admin/localization/overlay-packs')
      setPacks(data.packs || [])
    } catch {
      setLoadError(true)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const change = async (pack, body, fallback) => {
    setBusyName(pack.name)
    setResult(null)
    try {
      await adminRequest(PACK(pack.name), { method: 'PATCH', body })
      await load()
      return true
    } catch (err) {
      setResult(failed(err, fallback))
      return false
    } finally {
      setBusyName(null)
    }
  }

  const toggle = (pack) => change(pack, { is_active: !pack.is_active }, `Unable to turn ${pack.label} ${pack.is_active ? 'off' : 'on'}.`)
  const save = (pack, form) => change(pack, {
    label: form.label,
    description: form.description || null,
    sort_order: Number(form.sort_order) || 0,
  }, `Unable to save ${pack.label}.`)

  const remove = async () => {
    const pack = deleteTarget
    setDeleteTarget(null)
    setBusyName(pack.name)
    setResult(null)
    try {
      await adminRequest(PACK(pack.name), { method: 'DELETE' })
      setResult(ok(`Deleted ${pack.label}.`))
      await load()
    } catch (err) {
      setResult(failed(err, `Unable to delete ${pack.label}.`))
    } finally {
      setBusyName(null)
    }
  }

  let list
  if (loadError) list = <ErrorState title="Unable to load the packs" onRetry={load} />
  else if (!packs) list = <LoadingState label="Loading the packs" />
  else if (packs.length === 0) list = <EmptyState title="No packs yet" description="Upload one above." />
  else {
    list = (
      <ul aria-label="Packs" className="divide-y divide-line">
        {packs.map((p) => (
          <PackRow key={p.name} pack={p} busy={busyName === p.name} onToggle={toggle} onSave={save} onDelete={setDeleteTarget} />
        ))}
      </ul>
    )
  }

  return (
    <div className="space-y-6">
      <BaseFile />
      <UploadPack onUploaded={load} />
      <Section id="admin-packs" title={packs ? `Packs (${packs.length})` : 'Packs'}>
        <Message result={result} />
        {list}
      </Section>
      <ConfirmAction
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null) }}
        title={deleteTarget ? `Delete ${deleteTarget.label}?` : ''}
        confirmLabel="Delete the pack"
        onConfirm={remove}
      >
        {deleteTarget && (
          <p>
            The pack {deleteTarget.label} (<span data-code className="font-mono text-ink">{deleteTarget.name}</span>) and its lines are
            deleted. Players who turned it on stop getting its changes.
          </p>
        )}
      </ConfirmAction>
    </div>
  )
}
