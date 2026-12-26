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
  if (!cost) return null
  if (cost.text) return <span>{cost.text}</span>
  return (
    <span>
      <PrivacyMask placeholder="$•••" value={cost.dollars}>{`$${cost.dollars.toLocaleString('en-US')}`}</PrivacyMask>
    </span>
  )
}

/**
 * One ship: picture, name (linked to its page when it has one), custom name
 * and pledge, then its cover in words, what it cost and when it was pledged.
 * The account marker sits last, as the row variant needs.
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
          <h3 className="break-words font-semibold text-ink">
            {ship.slug ? <Link to={`/ships/${ship.slug}`} className={`rounded underline-offset-4 hover:underline ${focusRing}`}>{ship.ship_name}</Link> : ship.ship_name}
          </h3>
          {ship.custom_name && <p className="break-words text-sm text-ink-muted">Named “{ship.custom_name}”</p>}
          {ship.pledge_name && <p className="break-words text-sm text-ink-muted">{ship.pledge_name}</p>}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 sm:mt-0 sm:w-64 sm:shrink-0 sm:justify-end">
          <p className="text-base font-semibold text-ink">{insuranceText(ship)}</p>
          {!!ship.warbond && <Tag>Warbond</Tag>}
          <p className="flex w-full flex-wrap gap-x-3 text-sm text-ink-muted sm:justify-end">
            <Cost raw={ship.pledge_cost} />
            {date && <span>{`Pledged ${date}`}</span>}
          </p>
        </div>
      </div>
      <AccountMarker rsiAccountId={ship.rsi_account_id} accounts={accounts} variant="row" />
    </li>
  )
}
