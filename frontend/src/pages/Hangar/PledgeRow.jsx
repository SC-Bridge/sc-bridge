import AccountMarker from '../../components/AccountMarker'
import Disclosure from '../../ui/Disclosure'
import { PledgeItemRow } from './HangarItem'
import { formatPledgeDate, pledgeDetailText } from './hangarList'

/**
 * One pledge as a row that opens to show what is in it. Closed: the pledge's
 * name, how many items and its value (or, in melt mode, what it melts for).
 * Open: when it was pledged, a warning when melting it gives up a ship, then
 * every item inside.
 */
export default function PledgeRow({ pledge, isMelt, accounts }) {
  const date = formatPledgeDate(pledge.date)
  return (
    <Disclosure
      summary={(
        <span className="flex items-center gap-3">
          <AccountMarker rsiAccountId={pledge.accountId} accounts={accounts} variant="cell" />
          <span className="min-w-0 break-words">{pledge.title}</span>
        </span>
      )}
      detail={pledgeDetailText(pledge, isMelt)}
    >
      <div className="space-y-2">
        {date && <p className="text-sm text-ink-muted">Pledged on {date}</p>}
        {isMelt && pledge.reclaimable && pledge.hasShip && (
          <p className="text-sm text-ink">Melting this pledge gives up a ship.</p>
        )}
        <ul aria-label={`In ${pledge.title}`} className="divide-y divide-line">
          {pledge.items.map((item) => <PledgeItemRow key={item.id} item={item} />)}
        </ul>
      </div>
    </Disclosure>
  )
}
