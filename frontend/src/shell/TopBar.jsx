import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import { AREAS } from './navigation'
import AccountMenu from './AccountMenu'
import PhoneMenu from './PhoneMenu'
import IconButton from '../ui/IconButton'
import { focusRing } from '../ui/focusRing'

// The top bar (design §4). From the phone breakpoint (768 px, md) up: logo,
// the five areas, search, account menu, with the current area marked. Below
// it: logo, a search button and a menu button that opens every page in a
// sheet (plan 12).
export default function TopBar({ current }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface-page">
      <div className="flex h-16 items-center gap-4 px-4 md:px-6">
        <Link to="/" className={`flex min-h-11 shrink-0 items-center gap-2 rounded-lg font-wide text-lg text-ink ${focusRing}`}>
          <img src="/logo.png" alt="" className="h-6 w-6" />
          SC Bridge
        </Link>

        <nav aria-label="Areas" className="hidden md:block">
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

        {/* Search arrives with plans 13 and 14; these keep its place. */}
        <div data-shell="desktop-only" className="ml-auto hidden items-center gap-2 md:flex">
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

        <div data-shell="phone-only" className="ml-auto flex items-center gap-1 md:hidden">
          <IconButton label="Search is coming soon" icon={Search} disabled />
          <PhoneMenu />
        </div>
      </div>
    </header>
  )
}
