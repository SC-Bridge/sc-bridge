// Items as rows: a small render, the name (a link when the item has a page),
// an optional line under it and a few labelled values on the right (Buy and
// Sell, or the chance to find it). Used by a shop's stock and a location's
// loot (UX overhaul plans 29 and 30).
// rows: [{ key, name, to?, render?, detail?, values: [{ label, value }] }].
// A value that is missing is left out. The name keeps at least 12rem, so on
// a phone the values wrap under it instead of squeezing it.
import { Link } from 'react-router-dom'
import ItemImage from '../../components/ItemImage'
import { focusRing } from '../../ui/focusRing'

export default function ItemRows({ label, rows }) {
  return (
    <ul aria-label={label} className="divide-y divide-line">
      {rows.map((item) => {
        const values = (item.values || []).filter((v) => v.value != null && v.value !== '')
        const body = (
          <>
            <span className="block w-16 shrink-0">
              {item.render
                ? <ItemImage render={item.render} alt="" aspectRatio="thumbnail" className="!bg-transparent" />
                : <span aria-hidden="true" className="block h-12 w-16" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block break-words text-base text-ink ${item.to ? 'font-semibold' : ''}`}>{item.name}</span>
              {item.detail && <span className="block text-sm text-ink-muted">{item.detail}</span>}
            </span>
          </>
        )
        return (
          <li key={item.key} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
            {item.to
              ? <Link to={item.to} className={`flex min-h-11 min-w-[12rem] flex-1 items-center gap-3 rounded-lg hover:bg-surface-raised ${focusRing}`}>{body}</Link>
              : <div className="flex min-h-11 min-w-[12rem] flex-1 items-center gap-3">{body}</div>}
            {values.length > 0 && (
              <dl className="flex gap-6 pl-[4.75rem] sm:pl-0 sm:text-right">
                {values.map((v) => (
                  <div key={v.label} className="flex flex-col-reverse">
                    <dt className="text-sm text-ink-muted">{v.label}</dt>
                    <dd className="text-base font-semibold tabular-nums text-ink">{v.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </li>
        )
      })}
    </ul>
  )
}
