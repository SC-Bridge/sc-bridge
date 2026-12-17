import { useEffect } from 'react'

// Label and value pairs for a detail page, under an optional heading.
// items: [{ label, value }]. A fact the object does not have (null, undefined
// or '') is simply left out. A value that cannot be shown (NaN) is left out
// and logged. With no facts to show, nothing renders.

const absent = (v) => v === undefined || v === null || v === ''
const broken = (v) => typeof v === 'number' && Number.isNaN(v)

export default function FactList({ title, items, className = '' }) {
  const shown = items.filter((i) => !absent(i.value) && !broken(i.value))
  const droppedKey = items.filter((i) => broken(i.value)).map((i) => i.label).join('|')

  useEffect(() => {
    for (const label of droppedKey ? droppedKey.split('|') : []) {
      console.warn(`FactList: "${label}" has no usable value, left out`)
    }
  }, [droppedKey])

  if (shown.length === 0) return null
  return (
    <div className={`space-y-3 ${className}`}>
      {title && <h3 className="text-base font-semibold text-ink">{title}</h3>}
      <dl className="divide-y divide-line">
        {shown.map(({ label, value }) => (
          <div key={label} className="flex items-baseline justify-between gap-4 py-2">
            <dt className="text-sm text-ink-muted">{label}</dt>
            <dd className="text-right text-base text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
