import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { focusRing } from './focusRing'

// A row that opens to show more under it, on the native <details> element so
// it works with the keyboard and screen readers as they expect. summary is the
// row; detail is a short line beside it ("8 items"), which drops under the
// row on phones and keeps to under half the row above them. The content is only
// rendered while open, so a long list of closed rows stays light.
export default function Disclosure({ summary, detail, defaultOpen = false, children, className = '' }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <details
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className={`group rounded-xl border border-line bg-surface-card ${className}`}
    >
      <summary className={`flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 sm:flex-nowrap rounded-xl px-4 py-3 text-ink hover:bg-surface-raised [&::-webkit-details-marker]:hidden ${focusRing}`}>
        <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-muted transition-transform group-open:rotate-90 motion-reduce:transition-none" />
        <span className="min-w-0 flex-1 font-semibold">{summary}</span>
        {detail && <span className="basis-full pl-7 text-sm text-ink-muted sm:max-w-[45%] sm:basis-auto sm:pl-0 sm:text-right">{detail}</span>}
      </summary>
      {open && <div className="border-t border-line px-4 py-3">{children}</div>}
    </details>
  )
}
