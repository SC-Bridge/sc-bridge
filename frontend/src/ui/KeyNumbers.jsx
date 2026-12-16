import { useEffect } from 'react'

// Numbers that matter most, each set large with its label under it in
// sentence case. items: [{ label, value, unit? }]. A value that cannot be
// shown (missing or NaN) is left out and logged, never printed.
// size: md for tiles and rows, lg for a detail page.

const unusable = (v) => v === undefined || v === null || v === '' || Number.isNaN(v)

const VALUE_SIZE = { md: 'text-xl', lg: 'text-2xl' }

export default function KeyNumbers({ items, size = 'md', className = '' }) {
  const shown = items.filter((i) => !unusable(i.value))
  const dropped = items.filter((i) => unusable(i.value)).map((i) => i.label)
  const droppedKey = dropped.join('|')

  useEffect(() => {
    for (const label of droppedKey ? droppedKey.split('|') : []) {
      console.warn(`KeyNumbers: no value for "${label}", left out`)
    }
  }, [droppedKey])

  return (
    <dl className={`flex flex-wrap gap-x-6 gap-y-3 ${className}`}>
      {shown.map(({ label, value, unit }) => (
        <div key={label} className="flex flex-col-reverse">
          <dt className="text-sm text-ink-muted">{label}</dt>
          <dd className={`font-wide ${VALUE_SIZE[size]} font-semibold text-ink`}>
            {value}
            {unit && <span className="text-base font-normal text-ink-muted"> {unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}
