import React from 'react'
import { usd, displayName, roleOf, rebuyPrice, iaeReasons, FLAGS, REBUY_DECISIONS } from '../../lib/hangarCleanup'
import { renderUrl } from '../../lib/renders'
import AccountMarker from '../../components/AccountMarker'
import Button from '../../ui/Button'
import Checkbox from '../../ui/Checkbox'
import Select from '../../ui/Select'
import Stage from '../../ui/Stage'
import Tag from '../../ui/Tag'
import { MoneyInput, DECISIONS, PANEL } from './ui'

/** Only ship pledges with melt value can be rebought at IAE. */
export const canRebuy = (r) => r.cat === 'Ship' && r.meltable && r.value > 0

/**
 * Accounts a pledge can be gifted to: every other account when the pledge is
 * giftable, plus the account it is already gifted to so the saved choice shows.
 */
function giftTargetsFor(r, d, giftTargets) {
  if (!giftTargets) return []
  const current = d?.decision === 'gift' ? d.gift_to_account_id : null
  return giftTargets.filter((t) => (r.giftable && t.id !== r.rsiAccountId) || t.id === current)
}

const decisionValue = (d) => (d?.decision === 'gift' ? `gift:${d.gift_to_account_id}` : d?.decision ?? '')

function effectiveSuggestion(r, d) {
  if (d?.buy_ingame && r.meltable && r.value > 0 && r.cat !== 'CCU') {
    return { action: 'melt-ig', label: 'Melt, buy in-game', reasons: ['You marked this as buyable with aUEC.', ...r.suggestion.reasons] }
  }
  return r.suggestion
}

const PICTURE = 'h-24 w-full shrink-0 rounded-xl p-1 sm:h-20 sm:w-32'
const H4 ='text-base font-semibold text-ink'

/** What the open card shows: why, the CCU chain and IAE rebuy, and the contents. */
function Detail({ r, d, decisions, onDecide }) {
  const s = effectiveSuggestion(r, d)
  const canIg = r.meltable && r.value > 0 && r.cat !== 'CCU'
  const canIae = canRebuy(r)
  const price = canIae ? rebuyPrice(r, decisions) : null
  const items = r.items.filter((i) => i.kind !== 'Insurance')
  const auec = r.ships.find((x) => x.price_auec)?.price_auec
  const facts = [`Pledge ${r.id}`, r.date || 'No date', r.currency, r.warbond && 'Warbond', r.giftable && 'Giftable'].filter(Boolean)
  return (
    <div className="grid gap-6 border-t border-line pt-4 md:grid-cols-2 xl:grid-cols-3">
      <div className="min-w-0 space-y-2">
        <h4 className={H4}>Why</h4>
        <ul className="list-disc space-y-1 pl-5 text-base text-ink-muted">{s.reasons.map((x) => <li key={x}>{x}</li>)}</ul>
        {canIg && (
          <Checkbox
            label={`Buyable in-game with aUEC${auec ? ` (${Number(auec).toLocaleString('en-US')} aUEC)` : ''}`}
            checked={!!d?.buy_ingame}
            onChange={(on) => onDecide(r.id, { buy_ingame: on })}
          />
        )}
        <p className="text-sm text-ink-muted">{facts.join(', ')}</p>
      </div>
      {r.cat === 'Ship' && (
        <div className="min-w-0 space-y-2">
          <h4 className={H4}>CCU chain</h4>
          {r.chain.length
            ? (
              <ol aria-label="CCU steps" className="flex flex-wrap items-center gap-2 text-base text-ink">
                <li><Tag>{r.chain[0].from}</Tag></li>
                {r.chain.map((c, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span aria-hidden="true" className="text-ink-muted">→</span>
                    <Tag>{c.to}{c.value != null && `, ${usd(c.value)}`}</Tag>
                  </li>
                ))}
              </ol>
            )
            : <p className="text-base text-ink-muted">{r.upgraded ? 'Upgraded, but the sync has no upgrade log for it. The base is guessed from the pledge name.' : 'Not upgraded: this is the original hull.'}</p>}
          {canIae && (
            <div className="space-y-3 pt-2">
              <h4 className={H4}>Melt and rebuy at IAE</h4>
              <div className="flex flex-wrap items-end gap-3">
                <MoneyInput label={<>IAE price<span className="sr-only"> for {displayName(r)}</span></>} cents={price.cents} onCommit={(c) => onDecide(r.id, { iae_price_cents: c })} />
                <p className="pb-3 text-sm text-ink-muted">{price.source === 'yours' ? 'Your price' : price.source === 'store' ? 'RSI store price' : 'No price on file'}</p>
                {price.source === 'yours' && <Button variant="quiet" onClick={() => onDecide(r.id, { iae_price_cents: null })}>Use store price</Button>}
              </div>
              <ul className="list-disc space-y-1 pl-5 text-base text-ink-muted">{iaeReasons(r, decisions).map((x) => <li key={x}>{x}</li>)}</ul>
              {!REBUY_DECISIONS.has(d?.decision)
                ? <Button variant="secondary" onClick={() => onDecide(r.id, { decision: 'iae' })}>Plan this rebuy</Button>
                : <p className="text-sm text-ink-muted">{d.decision === 'iae-remelt' ? 'Planned: rebuy, then remelt. The rebuy price comes back as credit and the ship sits in Buy Back Pledges.' : 'Planned: counted in IAE rebuys and credit after.'}</p>}
            </div>
          )}
        </div>
      )}
      <div className="min-w-0 space-y-2">
        <h4 className={H4}>Contents ({items.length})</h4>
        <ul className="space-y-1 text-base text-ink">
          {items.slice(0, 30).map((i, idx) => (
            <li key={idx} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0">{i.title}{i.kind && <span className="text-ink-muted">, {i.kind}</span>}</span>
              {r.paintUnowned && i.kind === 'Skin' && r.paintUnowned.some((h) => i.title.startsWith(h)) && <Tag>No ship</Tag>}
            </li>
          ))}
          {items.length > 30 && <li className="text-ink-muted">{items.length - 30} more</li>}
        </ul>
      </div>
    </div>
  )
}

/** A short fact on the card: label and value, left out when there's no value. */
// Every card shows every fact in the same grid cell, so the cards line up (the
// kit's line-up rule); a fact the pledge lacks reads None.
function Fact({ label, children }) {
  return (
    <div className="flex min-w-0 gap-1">
      <dt className="shrink-0 text-ink-muted">{label}</dt>
      <dd className="min-w-0 break-words text-ink">{children || 'None'}</dd>
    </div>
  )
}

/** One pledge in the ledger: what it is, what it melts for, the suggestion, and its decision. */
export default function PledgeCard({ r, d, decisions, onDecide, isOpen, onToggle, giftTargets, markerAccounts, hideNotMeltable }) {
  const s = effectiveSuggestion(r, d)
  const name = displayName(r)
  const ship = r.cat === 'Ship' ? r.ships[0] : null
  // No render: an empty floor, not the ship's name a second time beside the heading.
  const src = ship && (renderUrl(ship.render, 512) || ship.image_url)
  const sub = [
    r.name !== name && r.name,
    r.cat === 'Ship' && r.chain.length ? `${r.chain.length} CCU step${r.chain.length > 1 ? 's' : ''}` : null,
    r.cat !== 'Ship' && r.cat !== 'CCU' ? `${r.items.length} item${r.items.length === 1 ? '' : 's'}` : null,
  ].filter(Boolean).join(', ')
  const decided = d?.decision && d.decision !== 'keep'
  const options = [
    ...DECISIONS.filter(([v]) => !REBUY_DECISIONS.has(v) || canRebuy(r) || d?.decision === v).map(([v, l]) => ({ value: v, label: l })),
    ...giftTargetsFor(r, d, giftTargets).map((t) => ({ value: `gift:${t.id}`, label: `Gift to ${t.name}${r.gift_done && d?.gift_to_account_id === t.id ? ' (done)' : ''}` })),
  ]
  const flags = r.flags.filter((f) => f !== 'not-meltable' || !hideNotMeltable)

  return (
    <li id={`hc-row-${r.id}`} className={`${PANEL} space-y-4 p-4 ${decided ? 'border-ink' : ''}`}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        {ship && (src
          ? <Stage src={src} name={ship.name} compact className={PICTURE} imgClassName="drop-shadow-md" />
          : <div aria-hidden="true" className={`studio-floor ${PICTURE}`} />)}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
            <div className="min-w-0">
              <h3 className="flex items-center gap-2 text-lg font-semibold text-ink">
                <span className="min-w-0">{name}</span>
                {markerAccounts && <AccountMarker rsiAccountId={r.rsiAccountId} accounts={markerAccounts} variant="cell" />}
              </h3>
              {sub && <p className="text-sm text-ink-muted">{sub}</p>}
            </div>
            <p className="text-base font-semibold tabular-nums text-ink">{r.meltable ? `Melts for ${usd(r.value)}` : 'Can’t be melted'}</p>
          </div>
          <dl className="grid grid-cols-1 gap-x-5 gap-y-1 text-sm sm:grid-cols-2 xl:grid-cols-4">
            <Fact label="Role">{roleOf(r)}</Fact>
            <Fact label="Type">{r.cat}</Fact>
            <Fact label="Insurance">{r.cat === 'Ship' || r.ins.tier !== 'none' ? r.ins.label : null}</Fact>
            <Fact label="CCU’d from">{r.cat === 'Ship' ? r.base : null}</Fact>
          </dl>
          <div className="flex flex-wrap gap-2">
            <Tag strong>Suggested:&nbsp;<span>{s.label}</span></Tag>
            {flags.map((f) => <Tag key={f} title={FLAGS[f].tip}>{FLAGS[f].label}</Tag>)}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Select
          label={<>Decision<span className="sr-only"> for {name}</span></>}
          value={decisionValue(d)}
          onChange={(v) => onDecide(r.id, v.startsWith('gift:') ? { decision: 'gift', gift_to_account_id: Number(v.slice(5)) } : { decision: v || null })}
          options={options}
          className="min-w-[16rem]"
        />
        <Button variant="quiet" aria-expanded={isOpen} onClick={onToggle}>
          {isOpen ? 'Hide details' : 'Show details'}<span className="sr-only"> for {name}</span>
        </Button>
      </div>
      {isOpen && <Detail r={r} d={d} decisions={decisions} onDecide={onDecide} />}
    </li>
  )
}
