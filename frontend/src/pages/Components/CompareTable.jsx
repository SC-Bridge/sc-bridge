import { Check, X } from 'lucide-react'
import RenderThumb from '../../components/RenderThumb'
import IconButton from '../../ui/IconButton'
import { compareColumns, cellValue, summary } from './componentsConfig'

// Chosen components side by side (UX overhaul plan 20). Where one figure is
// better than the rest, it is marked best in words as well as weight.

function winner(items, column) {
  if (!column.better) return null
  const values = items.map((i) => (typeof i[column.key] === 'number' && Number.isFinite(i[column.key]) ? i[column.key] : null))
  const valid = values.filter((v) => v !== null)
  if (valid.length < 2) return null
  const best = column.better === 'high' ? Math.max(...valid) : Math.min(...valid)
  if (valid.every((v) => v === best)) return null
  return values.indexOf(best)
}

export default function CompareTable({ items, apiType, onRemove }) {
  if (!items || items.length < 2) return null
  const rows = compareColumns(apiType).filter((c) => items.some((i) => cellValue(i, c) !== null))

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[32rem] text-sm">
        <caption className="sr-only">Comparison</caption>
        <thead>
          <tr className="border-b border-line">
            <td className="w-32" />
            {items.map((item) => (
              <th key={item.id} scope="col" className="px-3 pb-3 text-left align-top font-normal">
                <div className="relative space-y-2">
                  <RenderThumb
                    render={item.render}
                    kind={item.render_variants_kind}
                    itemKey={item.render_item_key}
                    title={item.name}
                  />
                  <p className="pr-12 text-base font-semibold text-ink">{item.name}</p>
                  <p className="text-sm text-ink-muted">{summary(item)}</p>
                  {onRemove && (
                    <IconButton
                      label={`Remove ${item.name} from the comparison`}
                      icon={X}
                      onClick={() => onRemove(item.id)}
                      className="absolute right-0 top-0 border border-line bg-surface-card"
                    />
                  )}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((column) => {
            const best = winner(items, column)
            return (
              <tr key={column.key} className="border-b border-line last:border-0">
                <th scope="row" className="py-2 pr-3 text-left font-normal text-ink-muted">{column.label}</th>
                {items.map((item, i) => {
                  const value = cellValue(item, column)
                  const isBest = best === i
                  return (
                    <td key={item.id} className={`px-3 py-2 tabular-nums ${isBest ? 'font-semibold text-accent' : 'text-ink'}`}>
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
