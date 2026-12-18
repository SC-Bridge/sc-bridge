// One shop's stock and prices (UX overhaul plan 29), in the kit Dialog: a
// sheet on phones. Each loot item links to its item page.
import { Link } from 'react-router-dom'
import { useAPI } from '../../hooks/useAPI'
import ItemImage from '../../components/ItemImage'
import Dialog from '../../ui/Dialog'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import { focusRing } from '../../ui/focusRing'
import { shopStock, shopTypeLabel, plural } from './locationsList'

const price = (v) => `${v.toLocaleString()} aUEC`

export default function ShopStockDialog({ shop, onClose }) {
  const { data, loading, error, refetch } = useAPI(`/gamedata/shops/${encodeURIComponent(shop.slug)}/inventory`)
  const stock = shopStock(data)
  // Nearest place first: "at Lorville, Hurston, Stanton".
  const where = shop.place ? ` at ${shop.place.split(', ').reverse().join(', ')}` : ''

  let body
  if (error) {
    if (typeof error === 'string' || error instanceof Error) console.error('[locations] shop stock failed', error)
    body = <ErrorState title="This shop's stock didn't load" description="Try again in a moment." onRetry={refetch} />
  } else if (loading || !data) {
    body = <LoadingState label="Loading stock" />
  } else if (stock.length === 0) {
    body = <EmptyState title="Nothing listed" description="The game data lists no stock for this shop." />
  } else {
    body = (
      <ul aria-label={`What ${shop.name} stocks`} className="divide-y divide-line">
        {stock.map((item) => {
          const label = (
            <>
              <span className="block w-16 shrink-0">
                {item.render
                  ? <ItemImage render={item.render} alt="" aspectRatio="thumbnail" className="!bg-transparent" />
                  : <span aria-hidden="true" className="block h-12 w-16" />}
              </span>
              <span className={`min-w-0 flex-1 break-words text-base text-ink ${item.to ? 'font-semibold' : ''}`}>{item.name}</span>
            </>
          )
          return (
            <li key={item.key} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
              {item.to
                ? <Link to={item.to} className={`flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg hover:bg-surface-raised ${focusRing}`}>{label}</Link>
                : <div className="flex min-h-11 min-w-0 flex-1 items-center gap-3">{label}</div>}
              <dl className="flex gap-6 pl-[4.75rem] text-right sm:pl-0">
                {item.buy != null && (
                  <div className="flex flex-col-reverse">
                    <dt className="text-sm text-ink-muted">Buy</dt>
                    <dd className="text-base font-semibold tabular-nums text-ink">{price(item.buy)}</dd>
                  </div>
                )}
                {item.sell != null && (
                  <div className="flex flex-col-reverse">
                    <dt className="text-sm text-ink-muted">Sell</dt>
                    <dd className="text-base font-semibold tabular-nums text-ink">{price(item.sell)}</dd>
                  </div>
                )}
              </dl>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => { if (!open) onClose() }}
      title={shop.name}
      description={`${shopTypeLabel(shop.type)} shop${where}. ${plural(shop.items, 'item')}.`}
      wide
      sheetOnPhone
    >
      {body}
    </Dialog>
  )
}
