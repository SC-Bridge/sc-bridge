import { ArrowDown, ArrowUp } from 'lucide-react'
import RenderThumb from '../../components/RenderThumb'
import Checkbox from '../../ui/Checkbox'
import { focusRing } from '../../ui/focusRing'
import { PHONE_COLUMNS, cellValue, summary } from './componentsConfig'

// One table of key numbers (UX overhaul plan 20). On phones a row keeps its
// name and first two numbers; tapping the name opens every number. Compare
// boxes show from md up (the detail sheet has one on phones).
// sort: { key, dir } shown on the headers; onSort(key) changes it.

const wide = (i) => (i >= PHONE_COLUMNS ? 'hidden md:table-cell' : '')

function ariaSort(sort, key) {
  if (sort?.key !== key) return undefined
  return sort.dir === 'asc' ? 'ascending' : 'descending'
}

function SortHeader({ label, columnKey, sort, onSort, align = 'right' }) {
  if (!onSort) return label
  const Icon = sort?.dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <button
      type="button"
      onClick={() => onSort(columnKey)}
      aria-label={`Sort by ${label}`}
      className={`inline-flex min-h-11 items-center gap-1 ${align === 'right' ? 'justify-end' : ''} ${sort?.key === columnKey ? 'text-ink' : ''} ${focusRing}`}
    >
      {label}
      {sort?.key === columnKey && <Icon aria-hidden="true" className="h-4 w-4" />}
    </button>
  )
}

export default function ComponentTable({
  components, columns, label = 'Components', sort, onSort, onOpen,
  isSelected, onToggleCompare, compareCount, maxCompare,
}) {
  const numbers = columns.filter((c) => c.key !== 'name')
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-sm">
        <caption className="sr-only">{label}</caption>
        <thead className="border-b border-line text-ink-muted">
          <tr>
            <th scope="col" className="hidden md:table-cell w-14 px-3 text-left font-normal">
              <span className="sr-only">Compare</span>
            </th>
            <th scope="col" aria-sort={ariaSort(sort, 'name')} className="px-3 text-left font-normal">
              <SortHeader label="Name" columnKey="name" sort={sort} onSort={onSort} align="left" />
            </th>
            {numbers.map((c, i) => (
              <th key={c.key} scope="col" aria-sort={ariaSort(sort, c.key)} className={`${wide(i)} whitespace-nowrap px-3 text-right font-normal`}>
                <SortHeader label={c.label} columnKey={c.key} sort={sort} onSort={onSort} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {components.map((comp) => {
            const selected = isSelected(comp.id)
            const facts = summary(comp)
            return (
              <tr key={comp.id} className={`relative border-b border-line last:border-0 ${selected ? 'bg-surface-raised' : 'hover:bg-surface-raised'}`}>
                <td className="hidden md:table-cell relative z-10 px-3">
                  <Checkbox
                    label={<span className="sr-only">Compare {comp.name}</span>}
                    checked={selected}
                    disabled={!selected && compareCount >= maxCompare}
                    onChange={() => onToggleCompare(comp.id)}
                  />
                </td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-3">
                    <div className="relative z-10 hidden shrink-0 sm:block">
                      <RenderThumb
                        render={comp.render}
                        kind={comp.render_variants_kind}
                        itemKey={comp.render_item_key}
                        title={comp.name}
                      />
                    </div>
                    <div className="min-w-0">
                      {onOpen ? (
                        <button
                          type="button"
                          onClick={() => onOpen(comp)}
                          className={`text-left text-base font-semibold text-ink after:absolute after:inset-0 ${focusRing}`}
                        >
                          {comp.name}
                        </button>
                      ) : (
                        <span className="text-base font-semibold text-ink">{comp.name}</span>
                      )}
                      {facts && <p className="text-sm text-ink-muted">{facts}</p>}
                    </div>
                  </div>
                </td>
                {numbers.map((c, i) => {
                  const value = cellValue(comp, c)
                  return (
                    <td key={c.key} className={`${wide(i)} whitespace-nowrap px-3 py-2 text-right tabular-nums text-ink`}>
                      {value ?? (
                        <>
                          <span aria-hidden="true" className="text-ink-muted">–</span>
                          <span className="sr-only">none</span>
                        </>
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
