import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import IconButton from './IconButton'

// Moves through pages of a list: first, previous, where you are, next, last.
// Nothing renders when everything fits on one page.
export default function Pagination({ page, pageCount, onChange, label = 'Pages', className = '' }) {
  if (pageCount <= 1) return null
  const atStart = page <= 1
  const atEnd = page >= pageCount
  return (
    <nav aria-label={label} className={`flex items-center justify-center gap-1 ${className}`}>
      <IconButton label="First page" icon={ChevronsLeft} disabled={atStart} onClick={() => onChange(1)} />
      <IconButton label="Previous page" icon={ChevronLeft} disabled={atStart} onClick={() => onChange(page - 1)} />
      <p className="px-3 text-sm text-ink-muted">Page {page} of {pageCount}</p>
      <IconButton label="Next page" icon={ChevronRight} disabled={atEnd} onClick={() => onChange(page + 1)} />
      <IconButton label="Last page" icon={ChevronsRight} disabled={atEnd} onClick={() => onChange(pageCount)} />
    </nav>
  )
}
