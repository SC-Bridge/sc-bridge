import { Link } from 'react-router-dom'
import { AREAS } from './navigation'
import AccountMenu from './AccountMenu'
import { focusRing } from '../ui/focusRing'

// The top bar (design §4): logo, the five areas, search, account menu. The
// area holding the current route is marked. Below the phone breakpoint the
// areas take their own row and scroll sideways until the phone shell
// (plan 12) replaces them with a menu.
export default function TopBar({ current }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface-page">
      <div className="flex flex-wrap items-center gap-x-4 px-4 md:h-16 md:flex-nowrap md:px-6">
        <Link to="/" className={`flex min-h-11 shrink-0 items-center gap-2 rounded-lg font-wide text-lg text-ink ${focusRing}`}>
          <img src="/logo.png" alt="" className="h-6 w-6" />
          SC Bridge
        </Link>

        <nav aria-label="Areas" className="order-last -mx-4 w-[calc(100%+2rem)] overflow-x-auto px-4 pb-2 md:order-none md:mx-0 md:w-auto md:overflow-visible md:p-0">
          <ul className="flex gap-1">
            {AREAS.map((a) => {
              const active = current?.id === a.id
              return (
                <li key={a.id}>
                  <Link
                    to={a.to}
                    aria-current={active ? 'true' : undefined}
                    className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors ${active ? 'bg-surface-raised text-ink' : 'text-ink-muted hover:text-ink'} ${focusRing}`}
                  >
                    {a.label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-2 py-2 md:py-0">
          {/* Search arrives with plans 13 and 14; this keeps its place. */}
          <label className="sr-only" htmlFor="site-search">Search SC Bridge</label>
          <input
            id="site-search"
            type="search"
            disabled
            placeholder="Search is coming soon"
            className="hidden min-h-11 w-64 rounded-lg border border-line bg-surface-card px-3 text-sm text-ink placeholder:text-ink-muted disabled:cursor-not-allowed lg:block"
          />
          <AccountMenu />
        </div>
      </div>
    </header>
  )
}
