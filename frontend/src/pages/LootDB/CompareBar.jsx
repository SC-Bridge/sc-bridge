import Button from '../../ui/Button'
import Dialog from '../../ui/Dialog'
import CompareTable from './CompareTable'
import { CATEGORY_NAMES } from './itemFinder'

// The items chosen to compare, along the bottom of the screen while any are
// chosen; Compare opens them side by side (UX overhaul plan 21).
export default function CompareBar({ items, max, category, onRemove, onClear }) {
  if (items.length === 0) return null
  const noun = (CATEGORY_NAMES[category] || 'Items').toLowerCase()
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface-card">
      <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <div>
          <p role="status" className="text-sm text-ink">{items.length} of {max} chosen to compare</p>
          <p className="text-sm text-ink-muted">Compare works within one category: {noun}.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="secondary" onClick={onClear}>Clear</Button>
          <Dialog title={`Compare ${noun}`} wide sheetOnPhone trigger={<Button>Compare</Button>}>
            {items.length < 2
              ? <p className="text-base text-ink-muted">Choose at least two to compare.</p>
              : <CompareTable items={items} category={category} onRemove={onRemove} />}
          </Dialog>
        </div>
      </div>
    </div>
  )
}
