// One shop's stock and prices (UX overhaul plan 29), in the kit Dialog: a
// sheet on phones. Each loot item links to its item page.
import { useAPI } from '../../hooks/useAPI'
import Dialog from '../../ui/Dialog'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import ItemRows from './ItemRows'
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
    const rows = stock.map((item) => ({
      ...item,
      values: [
        { label: 'Buy', value: item.buy != null ? price(item.buy) : null },
        { label: 'Sell', value: item.sell != null ? price(item.sell) : null },
      ],
    }))
    body = <ItemRows label={`What ${shop.name} stocks`} rows={rows} />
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
