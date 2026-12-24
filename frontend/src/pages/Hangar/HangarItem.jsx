import AccountMarker from '../../components/AccountMarker'
import Stage from '../../ui/Stage'
import { kindLabel, normaliseMediaUrl } from './Hangar.helpers'

// What an item is: its kind and its maker, in words.
function itemKind(item) {
  return [kindLabel(item.kind ?? 'uncategorised'), item.manufacturer_name || item.manufacturer_code]
    .filter(Boolean)
    .join(', ')
}

// The item's RSI picture on the studio floor. With no picture the floor stays
// empty: the name is printed beside it already.
function Picture({ item, className }) {
  const src = normaliseMediaUrl(item.image_url)
  if (!src) return <div aria-hidden="true" className={`studio-floor ${className}`} />
  return <Stage src={src} name={item.title} compact className={className} imgClassName="drop-shadow-md" />
}

function ItemName({ item, as: Tag = 'h3' }) {
  return (
    <>
      <Tag className="break-words font-semibold text-ink">{item.title}</Tag>
      {item.custom_name && <p className="break-words text-sm text-ink-muted">Named “{item.custom_name}”</p>}
      <p className="text-sm text-ink-muted">{itemKind(item)}</p>
    </>
  )
}

/** One item inside an open pledge: picture, name, kind and maker. */
export function PledgeItemRow({ item }) {
  return (
    <li className="flex items-center gap-4 py-3">
      <Picture item={item} className="h-16 w-24 shrink-0 rounded-lg p-1" />
      <div className="min-w-0 flex-1">
        <ItemName item={item} as="p" />
      </div>
    </li>
  )
}

/**
 * One item in the item view: picture, name, kind, the pledge it came in and
 * its value line (itemValueText). The account marker sits last, as the card
 * variant needs.
 */
export function ItemTile({ item, pledgeTitle, valueText, accounts }) {
  return (
    <li className="relative flex flex-col overflow-hidden rounded-xl border border-line bg-surface-card">
      <Picture item={item} className="h-36 w-full rounded-none p-2" />
      <div className="flex flex-1 flex-col gap-1 p-4">
        <ItemName item={item} />
        {pledgeTitle && <p className="break-words text-sm text-ink-muted">In {pledgeTitle}</p>}
        {valueText && <p className="mt-auto pt-2 text-base text-ink">{valueText}</p>}
      </div>
      <AccountMarker rsiAccountId={item.rsi_account_id} accounts={accounts} variant="card" />
    </li>
  )
}
