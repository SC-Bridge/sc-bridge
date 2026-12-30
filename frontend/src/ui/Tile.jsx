import { Link } from 'react-router-dom'
import Stage from './Stage'
import KeyNumbers from './KeyNumbers'
import { focusRing } from './focusRing'
import { firstKeyNumbers } from './showroomNumbers'

// One object in a gallery: render, name, maker, an optional note and up to
// four key numbers. The whole tile is the link. fit is passed to the Stage.
// stage={false} leaves the stage out, for things that have no render at all
// (a place, a faction) rather than one that is missing. The tile fills its
// grid cell and its key numbers sit at its foot, so tiles side by side line
// their numbers up however long the name or note is.
export default function Tile({ to, src, name, maker, note, numbers = [], fit, stage = true, className = '' }) {
  return (
    <Link
      to={to}
      className={`flex h-full flex-col gap-4 rounded-2xl border border-line bg-surface-card p-3 text-ink transition-colors hover:bg-surface-raised ${focusRing} ${className}`}
    >
      {stage && <Stage src={src} name={name} fit={fit} className="aspect-[4/3] w-full" />}
      <div className="space-y-1 px-1">
        <h3 className="font-wide text-lg font-semibold">{name}</h3>
        {maker && <p className="text-sm text-ink-muted">{maker}</p>}
        {note && <p className="text-sm text-ink-muted">{note}</p>}
      </div>
      {numbers.length > 0 && <KeyNumbers items={firstKeyNumbers(numbers, 'Tile')} layout="grid" className="mt-auto px-1 pb-1" />}
    </Link>
  )
}
