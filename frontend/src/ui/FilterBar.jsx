import { SlidersHorizontal } from 'lucide-react'
import Button from './Button'
import Sheet from './Sheet'

// Filters on the left, sort on the right. Below md (768 px, the same
// breakpoint as Sheet) the bar is one Filters button that opens filters and
// sort in a Sheet, with the number of filters set on the button.
// filters / sort: kit controls. activeCount: how many filters are set.
// container: passed to the Sheet (the kit preview uses it).
export default function FilterBar({ filters, sort, activeCount = 0, container, className = '' }) {
  const name = activeCount > 0 ? `Filters, ${activeCount} set` : 'Filters'
  return (
    <div className={className}>
      <div data-filterbar="desktop" className="hidden items-end justify-between gap-6 md:flex">
        <div className="flex flex-wrap items-end gap-3">{filters}</div>
        {sort && <div className="flex shrink-0 items-end gap-3">{sort}</div>}
      </div>
      <div data-filterbar="phone" className="md:hidden">
        <Sheet
          container={container}
          title="Filters"
          trigger={
            <Button variant="secondary" aria-label={name}>
              <SlidersHorizontal aria-hidden="true" className="h-5 w-5" />
              Filters
              {activeCount > 0 && (
                <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-accent px-1.5 text-sm text-surface-page">
                  {activeCount}
                </span>
              )}
            </Button>
          }
        >
          <div className="flex flex-col items-start gap-4">
            {filters}
            {sort}
          </div>
        </Sheet>
      </div>
    </div>
  )
}
