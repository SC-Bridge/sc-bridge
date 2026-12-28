import Dialog from '../../ui/Dialog'
import Button from '../../ui/Button'

// Asks before an admin action that changes or removes something. The message
// names what it affects. open/onOpenChange are controlled by the caller.
export default function ConfirmAction({ open, onOpenChange, title, confirmLabel, onConfirm, children }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title} sheetOnPhone>
      <div className="space-y-3 text-base text-ink-muted">{children}</div>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </Dialog>
  )
}
