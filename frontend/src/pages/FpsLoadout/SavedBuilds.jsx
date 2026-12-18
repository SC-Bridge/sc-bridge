// frontend/src/pages/FpsLoadout/SavedBuilds.jsx
import { useState } from 'react'
import Button from '../../ui/Button'
import Dialog from '../../ui/Dialog'
import TextField from '../../ui/TextField'

// Saved bench builds for the item on the bench (weapon or armour). Backed by
// /api/item-builds. Deleting asks first.
export default function SavedBuilds({ items = [], onLoad, onDelete, onSave, canSave = false }) {
  const [name, setName] = useState('')

  const save = () => {
    const trimmed = name.trim()
    if (!trimmed) return
    onSave(trimmed)
    setName('')
  }

  return (
    <div className="space-y-3">
      <h4 className="text-base font-semibold text-ink">Saved builds</h4>
      <div className="flex flex-wrap items-end gap-3">
        <TextField
          label="Build name"
          value={name}
          onChange={setName}
          placeholder="Build name"
          maxLength={100}
          disabled={!canSave}
          onKeyDown={(e) => { if (e.key === 'Enter') save() }}
          className="min-w-0 flex-1"
        />
        <Button variant="secondary" onClick={save} disabled={!canSave || !name.trim()}>Save build</Button>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-ink-muted">No saved builds for this item yet.</p>
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line">
          {items.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-2 px-3 py-1">
              <span className="min-w-0 flex-1 break-words text-base text-ink">{b.name}</span>
              <Button variant="quiet" onClick={() => onLoad(b)}>
                <span aria-hidden="true">Load</span>
                <span className="sr-only">Load {b.name}</span>
              </Button>
              <DeleteBuild build={b} onDelete={onDelete} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function DeleteBuild({ build, onDelete }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog
      title={`Delete ${build.name}?`}
      description="The build and its settings go for good."
      open={open}
      onOpenChange={setOpen}
      trigger={(
        <Button variant="quiet">
          <span aria-hidden="true">Delete</span>
          <span className="sr-only">Delete {build.name}</span>
        </Button>
      )}
    >
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={() => setOpen(false)}>Keep it</Button>
        <Button onClick={() => { setOpen(false); onDelete(build) }}>Delete build</Button>
      </div>
    </Dialog>
  )
}
