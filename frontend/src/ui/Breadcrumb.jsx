import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { focusRing } from './focusRing'

// Where this page sits. items: [{ label, to }]; the last item is the current
// page, so it has no link and carries aria-current.
export default function Breadcrumb({ items, className = '' }) {
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="flex flex-wrap items-center gap-1 text-sm text-ink-muted">
        {items.map((item, i) => {
          const last = i === items.length - 1
          return (
            <li key={`${item.label}-${i}`} className="flex items-center gap-1">
              {last ? (
                <span aria-current="page" className="text-ink">{item.label}</span>
              ) : (
                <>
                  <Link to={item.to} className={`rounded hover:text-ink hover:underline ${focusRing}`}>{item.label}</Link>
                  <ChevronRight aria-hidden="true" className="h-4 w-4" />
                </>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
