import { Link } from 'react-router-dom'
import Stage from '../../ui/Stage'
import KeyNumbers from '../../ui/KeyNumbers'
import { focusRing } from '../../ui/focusRing'
import { renderUrl } from '../../lib/renders'
import { itemName, itemNumbers, itemSummary } from './itemFinder'

// Today's item: a large render with its name and key numbers (UX overhaul
// plan 21). The whole panel links to the item's detail page.
export default function FeaturedItem({ item }) {
  const name = itemName(item)
  return (
    <section aria-label="Featured item">
      <Link
        to={`/loot/${item.uuid}/detail`}
        className={`grid items-center gap-6 rounded-2xl border border-line bg-surface-card p-4 text-ink transition-colors hover:bg-surface-raised md:grid-cols-5 md:p-6 ${focusRing}`}
      >
        <Stage src={renderUrl(item.render, 2048)} name={name} priority fit="contain" className="aspect-[4/3] w-full md:order-2 md:aspect-[16/9] md:col-span-3" />
        <div className="space-y-4 md:col-span-2">
          <div className="space-y-2">
            <p className="text-sm text-ink-muted">Featured today</p>
            <h2 className="font-wide text-2xl font-semibold sm:text-3xl md:text-4xl">{name}</h2>
            <p className="text-base text-ink-muted">{itemSummary(item, { withCategory: true })}</p>
          </div>
          <KeyNumbers items={itemNumbers(item)} size="lg" />
        </div>
      </Link>
    </section>
  )
}
