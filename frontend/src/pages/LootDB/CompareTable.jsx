import { Check, X } from 'lucide-react'
import RenderThumb from '../../components/RenderThumb'
import IconButton from '../../ui/IconButton'
import { compareBest, compareRows, compareValue, itemName, itemSummary } from './itemFinder'

// Chosen items side by side (UX overhaul plan 21). Where one figure is better
// than the rest it is marked best in words as well as weight.
export default function CompareTable({ items, category, onRemove }) {
  if (!items || items.length < 2) return null
  const rows = compareRows(category, items)

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[32rem] text-sm">
        <caption className="sr-only">Comparison</caption>
        <thead>
          <tr className="border-b border-line">
            <td className="w-40" />
            {items.map((item) => {
              const name = itemName(item)
              return (
                <th key={item.uuid} scope="col" className="px-3 pb-3 text-left align-top font-normal">
                  <div className="relative space-y-2">
                    <RenderThumb render={item.render} kind={item.render_variants_kind} itemKey={item.render_item_key} title={name} />
                    <p className="pr-12 text-base font-semibold text-ink">{name}</p>
                    <p className="text-sm text-ink-muted">{itemSummary(item)}</p>
                    <IconButton
                      label={`Remove ${name} from the comparison`}
                      icon={X}
                      onClick={() => onRemove(item.uuid)}
                      className="absolute right-0 top-0 border border-line bg-surface-card"
                    />
                  </div>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={items.length + 1} className="py-4 text-base text-ink-muted">These items have no figures to compare yet.</td>
            </tr>
          )}
          {rows.map((row) => {
            const best = compareBest(items, row)
            return (
              <tr key={row.key} className="border-b border-line last:border-0">
                <th scope="row" className="py-2 pr-3 text-left font-normal text-ink-muted">{row.label}</th>
                {items.map((item, i) => {
                  const value = compareValue(item, row)
                  const isBest = best === i
                  return (
                    <td key={item.uuid} className={`px-3 py-2 tabular-nums ${isBest ? 'font-semibold text-accent' : 'text-ink'}`}>
                      {value === null ? (
                        <>
                          <span aria-hidden="true" className="text-ink-muted">–</span>
                          <span className="sr-only">none</span>
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          {value}
                          {isBest && (
                            <>
                              <Check aria-hidden="true" className="h-4 w-4" />
                              <span className="sr-only">best</span>
                            </>
                          )}
                        </span>
                      )}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
