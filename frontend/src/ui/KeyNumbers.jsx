import { useEffect } from 'react'

// Numbers that matter most, each set large with its label under it in
// sentence case. items: [{ label, value, unit? }]. A value that cannot be
// shown (missing or NaN) is left out and logged, never printed.
// size: md for tiles and rows, lg for a detail page. layout: flow (default)
// lets the numbers wrap; grid sets them two to a line (Tile), so tiles side by
// side wrap the same whatever the values' length; columns makes each number a
// fixed-width column, right-aligned from sm up, so rows stacked one above
// another line up (ListRow). Lists line up which numbers each card shows with
// lineUpNumbers (showroomNumbers.js).

const unusable = (v) => v === undefined || v === null || v === '' || Number.isNaN(v)

const VALUE_SIZE = { md: 'text-xl', lg: 'text-2xl' }
const LIST = { flow: 'flex flex-wrap', grid: 'grid grid-cols-2', columns: 'flex flex-wrap' }
const CELL = { flow: '', grid: '', columns: 'sm:w-28 lg:w-36 sm:items-end sm:text-right' }
const VALUE_WRAP = { flow: '', grid: '', columns: 'whitespace-nowrap' }

export default function KeyNumbers({ items, size = 'md', layout = 'flow', className = '' }) {
  const shown = items.filter((i) => !unusable(i.value))
  const dropped = items.filter((i) => unusable(i.value)).map((i) => i.label)
  const droppedKey = dropped.join('|')

  useEffect(() => {
    for (const label of droppedKey ? droppedKey.split('|') : []) {
      console.warn(`KeyNumbers: no value for "${label}", left out`)
    }
  }, [droppedKey])

  return (
    <dl className={`${LIST[layout]} gap-x-6 gap-y-3 ${className}`}>
      {shown.map(({ label, value, unit }) => (
        <div key={label} className={`flex flex-col-reverse ${CELL[layout]}`}>
          <dt className="text-sm text-ink-muted">{label}</dt>
          <dd className={`font-wide ${VALUE_SIZE[size]} font-semibold tabular-nums text-ink ${VALUE_WRAP[layout]}`}>
            {value}
            {unit && <span className="text-base font-normal text-ink-muted"> {unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}
