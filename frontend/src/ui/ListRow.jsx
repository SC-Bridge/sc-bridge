import { Link } from 'react-router-dom'
import Stage from './Stage'
import KeyNumbers from './KeyNumbers'
import { focusRing } from './focusRing'
import { firstKeyNumbers } from './showroomNumbers'

// The same facts as a Tile in one row: a small render, name, maker and note, then
// the key numbers (they drop under the name when the row is too narrow to
// hold both). Each number is a fixed-width column at the row's right end, so
// rows stacked one above another line their numbers up. The whole row is
// the link. stage={false} leaves the render out (see Tile).
export default function ListRow({ to, src, name, maker, note, numbers = [], stage = true, className = '' }) {
  return (
    <Link
      to={to}
      className={`flex min-h-20 flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-line bg-surface-card p-3 text-ink transition-colors hover:bg-surface-raised ${focusRing} ${className}`}
    >
      {stage && <Stage src={src} name={name} compact className="h-16 w-24 shrink-0 rounded-lg p-1" imgClassName="drop-shadow-md" />}
      <div className="min-w-[12rem] flex-1">
        <h3 className="truncate font-wide text-lg font-semibold">{name}</h3>
        {maker && <p className="truncate text-sm text-ink-muted">{maker}</p>}
        {note && <p className="truncate text-sm text-ink-muted">{note}</p>}
      </div>
      {numbers.length > 0 && (
        <KeyNumbers items={firstKeyNumbers(numbers, 'ListRow')} layout="columns" className="w-full sm:ml-auto sm:w-auto sm:flex-nowrap" />
      )}
    </Link>
  )
}
