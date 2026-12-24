import { useState } from 'react'
import { X } from 'lucide-react'
import { setVehicleTags } from '../../hooks/useAPI'
import Button from '../../ui/Button'
import Dialog from '../../ui/Dialog'
import IconButton from '../../ui/IconButton'
import Pill from '../../ui/Pill'
import TextField from '../../ui/TextField'

const MAX_TAGS = 10
const MAX_LENGTH = 24

// A ship's own tags (issue 120): free-text labels a player puts on a fleet entry
// to group ships. Each tag shows the ships that carry it; Edit tags opens a
// dialog that saves the whole list at once (PUT /api/vehicles/:id/tags).
export default function ShipTags({ fleetId, shipName, tags = [], onUpdated, onFilterTag }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(tags)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  function start(next) {
    if (next) { setDraft(tags); setInput(''); setError(null) }
    setOpen(next)
  }

  function addTag() {
    const t = input.trim()
    if (!t) return
    if (t.length > MAX_LENGTH) { setError(`A tag can be ${MAX_LENGTH} characters at most.`); return }
    if (draft.some((x) => x.toLowerCase() === t.toLowerCase())) { setInput(''); return }
    if (draft.length >= MAX_TAGS) { setError(`A ship can have ${MAX_TAGS} tags at most.`); return }
    setDraft([...draft, t])
    setInput('')
    setError(null)
  }

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await setVehicleTags(fleetId, draft)
      onUpdated?.()
      setOpen(false)
    } catch (e) {
      console.error('[fleet] saving tags failed', e)
      setError("The tags didn't save. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {tags.map((tag) => (
        <Pill key={tag} onClick={() => onFilterTag?.(tag)} aria-label={`Show ships tagged ${tag}`}>
          {tag}
        </Pill>
      ))}
      <Dialog
        title={`Tags on ${shipName}`}
        description="Tags group your ships. Pick a tag on any ship to see the others that carry it."
        open={open}
        onOpenChange={start}
        trigger={<Button variant="quiet">{tags.length ? 'Edit tags' : 'Add a tag'}</Button>}
      >
        <div className="space-y-4">
          {draft.length === 0 ? (
            <p className="text-base text-ink-muted">No tags yet.</p>
          ) : (
            <ul aria-label="Tags" className="flex flex-wrap gap-2">
              {draft.map((tag) => (
                <li key={tag} className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-raised pl-4 text-sm text-ink">
                  {tag}
                  <IconButton label={`Remove ${tag}`} icon={X} onClick={() => setDraft(draft.filter((x) => x !== tag))} />
                </li>
              ))}
            </ul>
          )}
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => { e.preventDefault(); addTag() }}
          >
            <TextField label="New tag" value={input} onChange={setInput} maxLength={MAX_LENGTH} className="min-w-0 flex-1" />
            <Button type="submit" variant="secondary">Add tag</Button>
          </form>
          {error && <p role="alert" className="text-base text-ink">{error}</p>}
          <div className="flex justify-end gap-3">
            <Button variant="quiet" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save tags'}</Button>
          </div>
        </div>
      </Dialog>
    </div>
  )
}
