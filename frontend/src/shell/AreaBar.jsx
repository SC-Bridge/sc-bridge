import { Link } from 'react-router-dom'
import { focusRing } from '../ui/focusRing'

// The area bar (design §4): the current area's pages, one row under the top
// bar. The page holding the current route is marked; it scrolls sideways when
// the row is wider than the screen.
export default function AreaBar({ area, pages, pathname }) {
  const current = pages.find((pg) => pg.matches(pathname))
  return (
    <nav aria-label={`${area.label} pages`} className="border-b border-line bg-surface-page">
      <ul className="flex gap-1 overflow-x-auto px-4 md:px-6">
        {pages.map((pg) => {
          const active = pg === current
          return (
            <li key={pg.to}>
              <Link
                to={pg.to}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center whitespace-nowrap border-b-2 px-3 text-sm transition-colors ${active ? 'border-accent text-ink' : 'border-transparent text-ink-muted hover:text-ink'} ${focusRing}`}
              >
                {pg.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
