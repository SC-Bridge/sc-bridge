import { X } from 'lucide-react'
import Button from '../../ui/Button'
import Dialog from '../../ui/Dialog'
import IconButton from '../../ui/IconButton'
import { blueprintName, blueprintSummary, compareRows } from './blueprintFacts'

// The blueprints chosen to compare, along the bottom of the screen while any
// are chosen; Compare opens them side by side (UX overhaul plan 24). Compare
// works within one category, like the Item Finder's.
export default function BlueprintCompare({ items, max, category, onRemove, onClear }) {
  if (items.length === 0) return null
  const noun = category ? category.replace(/^(?!FPS)\w/, (c) => c.toLowerCase()) : 'blueprints'
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface-card">
      <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <div>
          <p role="status" className="text-sm text-ink">{items.length} of {max} chosen to compare</p>
          <p className="text-sm text-ink-muted">Compare works within one category: {noun}.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="secondary" onClick={onClear}>Clear</Button>
          <Dialog title={`Compare ${noun}`} wide sheetOnPhone trigger={<Button>Compare</Button>}>
            {items.length < 2
              ? <p className="text-base text-ink-muted">Choose at least two to compare.</p>
              : <CompareTable items={items} onRemove={onRemove} />}
          </Dialog>
        </div>
      </div>
    </div>
  )
}

function CompareTable({ items, onRemove }) {
  const rows = compareRows(items)
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[32rem] text-sm">
        <caption className="sr-only">Comparison</caption>
        <thead>
          <tr className="border-b border-line">
            <td className="w-40" />
            {items.map((bp) => {
              const name = blueprintName(bp)
              return (
                <th key={bp.id} scope="col" className="px-3 pb-3 text-left align-top font-normal">
                  <div className="relative space-y-1">
                    <p className="pr-12 text-base font-semibold text-ink">{name}</p>
                    <p className="text-sm text-ink-muted">{blueprintSummary(bp)}</p>
                    <IconButton
                      label={`Remove ${name} from the comparison`}
                      icon={X}
                      onClick={() => onRemove(bp)}
                      className="absolute right-0 top-0 border border-line bg-surface-card"
                    />
                  </div>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-b border-line last:border-0">
              <th scope="row" className="py-2 pr-3 text-left font-normal text-ink-muted">{row.label}</th>
              {row.values.map((value, i) => (
                <td key={items[i].id} className={`px-3 py-2 tabular-nums ${row.best === i ? 'font-semibold text-accent' : 'text-ink'}`}>
                  {value === null ? (
                    <>
                      <span aria-hidden="true" className="text-ink-muted">–</span>
                      <span className="sr-only">none</span>
                    </>
                  ) : (
                    <>
                      {value}
                      {row.best === i && <span className="ml-2 text-sm font-normal text-ink-muted">best</span>}
                    </>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
