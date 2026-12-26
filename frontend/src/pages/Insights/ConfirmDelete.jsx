import Dialog from '../../ui/Dialog'
import Button from '../../ui/Button'

// Asks before deleting a saved analysis or chat. open/onOpenChange are
// controlled by the caller.
export default function ConfirmDelete({ open, onOpenChange, title, onConfirm }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title}>
      <p className="text-base text-ink-muted">Once deleted, it can't be brought back.</p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={() => onOpenChange(false)}>Keep it</Button>
        <Button onClick={onConfirm}>Delete</Button>
      </div>
    </Dialog>
  )
}
