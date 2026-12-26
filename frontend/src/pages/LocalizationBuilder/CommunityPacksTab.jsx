import { useState } from 'react'
import Toggle from '../../ui/Toggle'
import Tag from '../../ui/Tag'
import Select from '../../ui/Select'
import Disclosure from '../../ui/Disclosure'
import TextField from '../../ui/TextField'
import Button from '../../ui/Button'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { KEY_CATEGORIES } from './constants'
import { countWord } from './localizationFacts'

function PackList({ packs, enabledPacks, onTogglePack }) {
  const on = new Set(enabledPacks)
  return (
    <ul className="space-y-3">
      {packs.map((p) => (
        <li key={p.name} className="rounded-xl border border-line bg-surface-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-48 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-ink">{p.label}</h3>
                {Number.isFinite(p.keyCount) && <Tag>{countWord(p.keyCount, 'string')}</Tag>}
              </div>
              {p.description && <p className="text-base text-ink-muted">{p.description}</p>}
            </div>
            <Toggle
              label={on.has(p.name) ? 'On' : 'Off'}
              checked={on.has(p.name)}
              onChange={() => onTogglePack(p.name)}
              aria-label={p.label}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}

// Optional: a kind of string can take its text from one chosen pack, over
// the packs switched on.
function PackPerKind({ packs, categoryPacks, onSetCategoryPack }) {
  const options = [{ value: '', label: 'The packs switched on' }, ...packs.map((p) => ({ value: p.name, label: p.label }))]
  return (
    <Disclosure summary="Choose a pack for each kind of string" detail="Optional">
      <p className="mb-3 text-base text-ink-muted">The pack you choose wins for that kind of string, over the packs switched on.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {KEY_CATEGORIES.map((cat) => (
          <Select
            key={cat.id}
            label={cat.label}
            value={categoryPacks[cat.id] || ''}
            onChange={(v) => onSetCategoryPack(cat.id, v)}
            options={options}
          />
        ))}
      </div>
    </Disclosure>
  )
}

function RequestPackForm() {
  const [url, setUrl] = useState('')
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null)

  const submit = async (e) => {
    e.preventDefault()
    if (!url.trim()) return
    setSending(true)
    setResult(null)
    try {
      const res = await fetch('/api/localization/pack-request', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim(), note: note.trim() || undefined }),
      })
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'The request didn’t send. Try again.')
      setResult({ ok: true, text: 'Request sent. Thanks: we’ll take a look.' })
      setUrl('')
      setNote('')
    } catch (err) {
      setResult({ ok: false, text: err.message })
    } finally {
      setSending(false)
    }
  }

  return (
    <form onSubmit={submit} aria-labelledby="loc-request" className="space-y-3">
      <h3 id="loc-request" className="text-base font-semibold text-ink">Ask for a pack</h3>
      <p className="text-base text-ink-muted">Know a community localization pack that should be here? Send its link.</p>
      <TextField label="Link to the pack" type="url" value={url} onChange={setUrl} className="max-w-xl" />
      <TextField label="What it changes (optional)" value={note} onChange={setNote} maxLength={1000} className="max-w-xl" />
      <Button type="submit" variant="secondary" disabled={sending || !url.trim()}>
        {sending ? 'Sending…' : 'Send request'}
      </Button>
      {result && (
        <p role={result.ok ? 'status' : 'alert'} className="text-base text-ink">{result.text}</p>
      )}
    </form>
  )
}

export default function CommunityPacksTab({
  packs, packsLoading, packsError, onRetryPacks,
  enabledPacks, onTogglePack, categoryPacks, onSetCategoryPack,
}) {
  let body
  if (packsLoading) body = <LoadingState label="Loading community packs" />
  else if (packsError) body = <ErrorState title="The community packs didn’t load" onRetry={onRetryPacks} />
  else if (packs.length === 0) {
    body = (
      <EmptyState
        title="No community packs yet"
        description="Packs are added as the community makes them. Enhancements has string changes built from SC Bridge’s own data, and you can ask for a pack below."
      />
    )
  } else {
    body = (
      <>
        <PackList packs={packs} enabledPacks={enabledPacks} onTogglePack={onTogglePack} />
        <PackPerKind packs={packs} categoryPacks={categoryPacks} onSetCategoryPack={onSetCategoryPack} />
      </>
    )
  }

  return (
    <section aria-labelledby="loc-packs" className="space-y-4">
      <div className="max-w-prose">
        <h2 id="loc-packs" className="font-wide text-lg font-semibold text-ink">Community packs</h2>
        <p className="mt-1 text-base text-ink-muted">String changes made by players. Switch a pack on to put its changes in your file.</p>
      </div>
      {body}
      <RequestPackForm />
    </section>
  )
}
