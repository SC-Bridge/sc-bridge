import Button from '../../ui/Button'
import Dialog from '../../ui/Dialog'
import CompareTable from './CompareTable'

// The components chosen to compare, along the bottom of the screen while any
// are chosen; Compare opens them side by side (UX overhaul plan 20).
export default function CompareBar({ items, max, label, apiType, onRemove, onClear }) {
  if (items.length === 0) return null
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface-card">
      <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center gap-3 px-4 py-3">
        <p role="status" className="text-sm text-ink">{items.length} of {max} chosen to compare</p>
        <div className="ml-auto flex gap-2">
          <Button variant="secondary" onClick={onClear}>Clear</Button>
          <Dialog title={`Compare ${label.toLowerCase()}`} wide sheetOnPhone trigger={<Button>Compare</Button>}>
            {items.length < 2
              ? <p className="text-base text-ink-muted">Choose at least two to compare.</p>
              : <CompareTable items={items} apiType={apiType} onRemove={onRemove} />}
          </Dialog>
        </div>
      </div>
    </div>
  )
}
