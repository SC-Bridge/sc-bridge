import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import AccountMarker from '../../components/AccountMarker'
import PrivacyMask from '../../components/PrivacyMask'
import { renderUrl } from '../../lib/renders'
import Stage from '../../ui/Stage'
import Tag from '../../ui/Tag'
import { focusRing } from '../../ui/focusRing'
import { costText, dateText, insuranceText } from './insuranceList'

const PICTURE = 'h-14 w-20 shrink-0 rounded-lg p-1 sm:h-16 sm:w-24'

function Cost({ raw }) {
  const cost = costText(raw)
  if (!cost) return <span>Cost not known</span>
  if (cost.text) return <span>{cost.text}</span>
  return (
    <span>
      <PrivacyMask placeholder="$•••" value={cost.dollars}>{`$${cost.dollars.toLocaleString('en-US')}`}</PrivacyMask>
    </span>
  )
}

// From sm up the cover, cost and pledge date are fixed-width columns, right-
// aligned, so every row puts them in the same place (the kit's line-up rule,
// ui/lineUpRule.test.js). A missing one keeps its column and says so.
const COLUMN = 'sm:shrink-0 sm:text-right'

/**
 * One ship: picture, name (linked to its page when it has one), warbond,
 * custom name and pledge, then its cover in words, what it cost and when it
 * was pledged. The account marker sits last, as the row variant needs.
 */
export default function InsuranceRow({ ship, accounts }) {
  const src = renderUrl(ship.render, 512) || ship.image_url
  const date = dateText(ship.pledge_date)

  useEffect(() => {
    if (!ship.slug) console.warn(`[insurance] no ship page for "${ship.ship_name}"`)
  }, [ship.slug, ship.ship_name])

  return (
    <li className="relative flex items-start gap-4 py-4 sm:items-center">
      {src
        ? <Stage src={src} name={ship.ship_name} compact className={PICTURE} imgClassName="drop-shadow-md" />
        : <div aria-hidden="true" className={`studio-floor ${PICTURE}`} />}
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="break-words font-semibold text-ink">
              {ship.slug ? <Link to={`/ships/${ship.slug}`} className={`rounded underline-offset-4 hover:underline ${focusRing}`}>{ship.ship_name}</Link> : ship.ship_name}
            </h3>
            {!!ship.warbond && <Tag>Warbond</Tag>}
          </div>
          {ship.custom_name && <p className="break-words text-sm text-ink-muted">Named “{ship.custom_name}”</p>}
          {ship.pledge_name && <p className="break-words text-sm text-ink-muted">{ship.pledge_name}</p>}
        </div>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 sm:mt-0 sm:flex-nowrap">
          <p data-column="cover" className={`break-words text-base font-semibold text-ink sm:w-28 ${COLUMN}`}>{insuranceText(ship)}</p>
          <p data-column="cost" className={`text-sm tabular-nums text-ink-muted sm:w-28 ${COLUMN}`}><Cost raw={ship.pledge_cost} /></p>
          <p data-column="date" className={`text-sm text-ink-muted sm:w-44 ${COLUMN}`}>{date ? `Pledged ${date}` : 'Pledge date not known'}</p>
        </div>
      </div>
      <AccountMarker rsiAccountId={ship.rsi_account_id} accounts={accounts} variant="row" />
    </li>
  )
}
