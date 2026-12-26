import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { deleteOrg } from '../../hooks/useAPI'
import Dialog from '../../ui/Dialog'
import Button from '../../ui/Button'
import TextField from '../../ui/TextField'

// Asks before deleting the org: says what goes, and Delete stays off until
// the org's name is typed exactly. On success the player lands on /orgs.
export default function DeleteOrgDialog({ slug, orgName }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  function onOpenChange(next) {
    setOpen(next)
    if (!next) {
      setTyped('')
      setError('')
    }
  }

  async function onDelete() {
    setDeleting(true)
    setError('')
    try {
      await deleteOrg(slug)
      navigate('/orgs')
    } catch (err) {
      console.error('Org settings: deleting the org failed', err)
      setError(err.message || 'The org was not deleted. Try again.')
      setDeleting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      sheetOnPhone
      title={`Delete ${orgName}?`}
      description="The org, its members list and its ops go for everyone. Members keep their own ships. This can't be undone."
      trigger={<Button variant="secondary">Delete this org</Button>}
    >
      <div className="mt-4 space-y-4">
        <TextField
          label={`Type ${orgName} to confirm`}
          value={typed}
          onChange={setTyped}
          autoComplete="off"
        />
        {error && <p role="alert" className="rounded-lg border border-line px-3 py-2 text-base text-ink">{error}</p>}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Keep the org</Button>
          <Button onClick={onDelete} disabled={typed !== orgName || deleting}>{deleting ? 'Deleting…' : 'Delete the org'}</Button>
        </div>
      </div>
    </Dialog>
  )
}
