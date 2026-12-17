import { Link } from 'react-router-dom'
import { AREAS } from './navigation'
import AccountMenu from './AccountMenu'
import PhoneMenu from './PhoneMenu'
import { InlineSearch, SearchDialog } from './SiteSearch'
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

        {/* Search (plan 14): the box from lg up, a Search button below it. */}
        <div data-shell="desktop-only" className="ml-auto hidden items-center gap-2 md:flex">
          <InlineSearch />
          <SearchDialog className="lg:hidden" />
          <AccountMenu />
        </div>

        <div data-shell="phone-only" className="ml-auto flex items-center gap-1 md:hidden">
          <SearchDialog />
          <PhoneMenu />
        </div>
      </div>
    </header>
  )
}
