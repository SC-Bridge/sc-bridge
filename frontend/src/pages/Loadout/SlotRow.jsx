import { RotateCcw, ShoppingCart } from 'lucide-react'
import IconButton from '../../ui/IconButton'
import { focusRing } from '../../ui/focusRing'
import { SlotThumb } from './loadoutHelpers'

// One slot of the loadout view (UX overhaul plan 17a): the part's render, a
// button that opens the parts that fit this slot, and the slot's actions.
// The render is its own button (it opens the large view), so it sits beside
// the slot button, never inside it.

export function SizeBox({ size }) {
  return (
    <span className="flex h-11 w-16 shrink-0 items-center justify-center rounded-lg border border-line text-sm text-ink">
      {size != null ? `Size ${size}` : 'No size'}
    </span>
  )
}

// item: what the thumbnail shows. name: the fitted part. lines: further
// facts, one per line. changed: the player swapped this part. stockName: the
// part the reset button puts back. thumbTitle: what the render shows, when it
// is not the slot's name (a rack shows its missile).
export default function SlotRow({ item, size, name, thumbTitle, lines = [], changed = false, stockName, onOpen, onReset, onAddToCart }) {
  const facts = lines.filter(Boolean)
  return (
    <div className="flex items-start gap-3 py-2">
      <div className="mt-1 hidden sm:block">
        <SlotThumb item={item} title={thumbTitle || name} aspectRatio="row" />
      </div>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Change ${name}`}
        className={`flex min-h-11 min-w-0 flex-1 items-start gap-4 rounded-lg px-2 py-1 text-left transition-colors hover:bg-surface-raised ${focusRing}`}
      >
        <SizeBox size={size} />
        <span className="min-w-0 flex-1">
          <span className={`block text-base ${changed ? 'font-semibold text-accent' : 'text-ink'}`}>{name}</span>
          {changed && <span className="block text-sm text-ink-muted">Changed from {stockName}</span>}
          {facts.map((line) => <span key={line} className="block text-sm text-ink-muted">{line}</span>)}
        </span>
      </button>
      <div className="flex shrink-0 flex-col items-start sm:flex-row">
        {changed && onReset && <IconButton label={`Put back ${stockName}`} icon={RotateCcw} onClick={onReset} />}
        {onAddToCart && <IconButton label={`Add ${name} to cart`} icon={ShoppingCart} onClick={onAddToCart} />}
      </div>
    </div>
  )
}

export function EmptySlot({ size }) {
  return (
    <div className="flex items-center gap-4 py-3 pl-2 sm:pl-[3.75rem]">
      <SizeBox size={size} />
      <span className="text-base text-ink-muted">Empty</span>
    </div>
  )
}
