// A table of figures. From sm up it is a table with a header row; on phones
// each row is a block of labelled values, the first column as its heading, so
// nothing scrolls sideways. columns: [{ key, label, align? }] (align 'right'
// for figures). rows: [{ key, [column key]: text or node }]. A missing value
// shows `empty`. With no rows, nothing.
export default function DataTable({ label, columns, rows, empty = 'None', className = '' }) {
  if (!rows || rows.length === 0) return null
  const [first, ...rest] = columns
  const show = (v) => (v === null || v === undefined || v === '' ? <span className="text-ink-muted">{empty}</span> : v)
  return (
    <div className={className}>
      <table aria-label={label} className="hidden w-full border-collapse text-base sm:table">
        <thead>
          <tr className="border-b border-line">
            {columns.map((c) => (
              <th key={c.key} scope="col" className={`px-3 py-2 text-sm font-semibold text-ink-muted ${c.align === 'right' ? 'text-right' : 'text-left'}`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-line last:border-b-0">
              {columns.map((c) => (
                <td key={c.key} className={`px-3 py-3 text-ink ${c.align === 'right' ? 'text-right tabular-nums' : 'text-left'}`}>
                  {show(r[c.key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul aria-label={label} className="divide-y divide-line sm:hidden">
        {rows.map((r) => (
          <li key={r.key} className="space-y-2 py-3">
            <div className="break-words text-base font-semibold text-ink">{show(r[first.key])}</div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
              {rest.map((c) => (
                <div key={c.key}>
                  <dt className="text-sm text-ink-muted">{c.label}</dt>
                  <dd className="break-words text-base tabular-nums text-ink">{show(r[c.key])}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  )
}
