import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import Button from './Button'
import { focusRing } from './focusRing'

// Rows that each lead to their own page: a name, a line of detail under it
// and a value on the right ("Kareah", "Weapons Large", "20%"). A row without
// `to` is plain text. A row with `place` ({ label, to? }) has a third line
// that is its own link (a shop, then where it is): the row's name is then the
// row's link, not the whole row. items: [{ key, label, to?, detail?, place?,
// value? }]. initial shows that many rows and a button for the rest. With no
// rows, nothing. `values` ([{ label, value }]) puts labelled figures on the
// right in place of `value` (a commodity's best buy and best sell).
export default function LinkList({ label, items, initial, className = '' }) {
  const [all, setAll] = useState(false)
  if (!items || items.length === 0) return null
  const limited = initial && items.length > initial
  const shown = limited && !all ? items.slice(0, initial) : items
  return (
    <div className={`space-y-3 ${className}`}>
      <ul aria-label={label} className="divide-y divide-line rounded-xl border border-line bg-surface-card">
        {shown.map(({ key, ...row }) => (
          <li key={key}>
            <Row {...row} />
          </li>
        ))}
      </ul>
      {limited && (
        <Button variant="quiet" onClick={() => setAll((v) => !v)}>
          {all ? 'Show fewer' : `Show all ${items.length}`}
        </Button>
      )}
    </div>
  )
}

function Row({ label, to, detail, place, value, values }) {
  if (place) return <PlaceRow label={label} to={to} detail={detail} place={place} value={value} />
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-base text-ink">{label}</span>
        {detail && <span className="block break-words text-sm text-ink-muted">{detail}</span>}
      </span>
      {value && <span className="shrink-0 text-right text-base font-semibold tabular-nums text-ink">{value}</span>}
      {values && (
        <dl className="shrink-0 space-y-1 text-right">
          {values.map((v) => (
            <div key={v.label} className="flex items-baseline justify-end gap-2">
              <dt className="text-sm text-ink-muted">{v.label}</dt>
              <dd className="text-base font-semibold tabular-nums text-ink">{v.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  )
  if (!to) return <div className="flex min-h-11 items-center gap-4 px-4 py-3">{body}</div>
  return (
    <Link to={to} className={`flex min-h-11 items-center gap-4 px-4 py-3 transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-surface-raised ${focusRing}`}>
      {body}
      <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-muted" />
    </Link>
  )
}

// The shop's link covers the row (a large target on phones); the place's
// link sits above it.
function PlaceRow({ label, to, detail, place, value }) {
  const link = `rounded underline-offset-4 hover:underline ${focusRing}`
  return (
    <div className={`relative flex min-h-11 items-center gap-4 px-4 py-3 ${to ? 'transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-surface-raised' : ''}`}>
      <span className="min-w-0 flex-1">
        {to
          ? <Link to={to} className={`block break-words text-base font-semibold text-ink after:absolute after:inset-0 ${link}`}>{label}</Link>
          : <span className="block break-words text-base font-semibold text-ink">{label}</span>}
        {detail && <span className="block break-words text-sm text-ink-muted">{detail}</span>}
        {place.to
          ? <Link to={place.to} className={`relative z-10 inline-block py-1 break-words text-sm text-accent ${link}`}>{place.label}</Link>
          : <span className="block break-words text-sm text-ink-muted">{place.label}</span>}
      </span>
      {value && <span className="shrink-0 text-right text-base font-semibold tabular-nums text-ink">{value}</span>}
    </div>
  )
}
