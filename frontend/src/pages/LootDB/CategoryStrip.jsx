import Pill from '../../ui/Pill'

// The categories as one row of pills with their counts (UX overhaul plan 21).
// On a phone the row scrolls sideways rather than wrapping into a wall.
// categories: [{ id, label, count }]; active: a category id or 'all'.
export default function CategoryStrip({ categories, total, active, onSelect }) {
  const pills = [{ id: 'all', label: 'All', count: total }, ...categories]
  return (
    <div role="group" aria-label="Category" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
      {pills.map((c) => (
        <Pill key={c.id} selected={active === c.id} onClick={() => onSelect(c.id)} className="shrink-0">
          {c.label}
          <span className="tabular-nums">{c.count.toLocaleString('en-US')}</span>
        </Pill>
      ))}
    </div>
  )
}
