import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu as MenuIcon } from 'lucide-react'
import Sheet from '../ui/Sheet'
import IconButton from '../ui/IconButton'
import { focusRing } from '../ui/focusRing'
import { useStatus } from '../hooks/useAPI'
import { AREAS, visiblePages } from './navigation'
import { useAccountItems } from './AccountMenu'

const rowClass = `flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-base ${focusRing}`

// The phone menu (UX overhaul plan 12, design §4): a Sheet with all five areas
// and their pages expanded, the current page marked, then the account entries.
// Choosing anything closes the sheet.
export default function PhoneMenu() {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const { data: status } = useStatus()
  const { items } = useAccountItems()

  return (
    <Sheet
      title="Menu"
      open={open}
      onOpenChange={setOpen}
      trigger={<IconButton label="Menu" icon={MenuIcon} />}
    >
      <nav aria-label="All pages" className="mt-4 flex flex-col gap-6">
        {AREAS.map((area) => {
          const pages = visiblePages(area, status?.features)
          const current = pages.find((pg) => pg.matches(pathname))
          return (
            <section key={area.id}>
              <h3 className="mb-1 px-3 text-sm text-ink-muted">{area.label}</h3>
              <ul aria-label={area.label}>
                {pages.map((pg) => (
                  <li key={pg.to}>
                    <Link
                      to={pg.to}
                      aria-current={pg === current ? 'page' : undefined}
                      onClick={() => setOpen(false)}
                      className={`${rowClass} ${pg === current ? 'bg-surface-raised font-medium text-ink' : 'text-ink hover:bg-surface-raised'}`}
                    >
                      {pg.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </nav>
      <ul aria-label="Account" className="mt-6 border-t border-line pt-4">
        {items.map(({ id, label, icon: Icon, onSelect }) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                onSelect()
              }}
              className={`${rowClass} text-ink hover:bg-surface-raised`}
            >
              <Icon aria-hidden="true" className="h-5 w-5 text-ink-muted" />
              {label}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
