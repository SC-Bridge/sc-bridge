import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { focusRing } from './focusRing'

// A row that opens to show more under it, on the native <details> element so
// it works with the keyboard and screen readers as they expect. summary is the
// row; detail is a short line beside it ("8 items"). The content is only
// rendered while open, so a long list of closed rows stays light.
export default function Disclosure({ summary, detail, defaultOpen = false, children, className = '' }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <details
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className={`group rounded-xl border border-line bg-surface-card ${className}`}
    >
      <summary className={`flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 text-ink hover:bg-surface-raised [&::-webkit-details-marker]:hidden ${focusRing}`}>
        <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-muted transition-transform group-open:rotate-90 motion-reduce:transition-none" />
        <span className="min-w-0 flex-1 font-semibold">{summary}</span>
        {detail && <span className="shrink-0 text-sm text-ink-muted">{detail}</span>}
      </summary>
      {open && <div className="border-t border-line px-4 py-3">{children}</div>}
    </details>
  )
}
