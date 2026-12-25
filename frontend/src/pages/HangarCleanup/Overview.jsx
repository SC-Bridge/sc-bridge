import React from 'react'
import { usd, CATEGORIES } from '../../lib/hangarCleanup'
import ShareBars from '../../ui/ShareBars'
import { MoneyInput, count, PANEL } from './ui'

/** One figure: the label under the number, an optional line under that. */
function Figure({ label, value, sub, size = 'text-xl', subClass = '' }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dd className={`order-2 font-wide ${size} font-semibold tabular-nums text-ink`}>{value}</dd>
      <dt className="order-1 text-sm text-ink-muted">{label}</dt>
      {sub && <dd className={`order-3 text-sm text-ink-muted ${subClass}`}>{sub}</dd>}
    </div>
  )
}

const minus = (c) => (c ? `−${usd(c)}` : usd(0))
const creditAfter = (after) => (after < 0 ? `−${usd(-after)}` : usd(after))

/**
 * The figures at the top of the plan: what's meltable, what's suggested, the
 * store credit to start from, and what the IAE plans cost. Planned melts and
 * credit after live in the totals bar, which stays on screen.
 */
export function Totals({ totals, credit, creditIsOverride, onCredit }) {
  const { meltableV, meltableN, suggestedV, suggestedN, rebuyV, rebuyN, buyV, buyN, insN } = totals
  return (
    <section aria-label="Your hangar in numbers" className={`${PANEL} grid gap-6 p-5 md:grid-cols-[minmax(0,1fr)_auto]`}>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 xl:grid-cols-5">
        <Figure label="Meltable" value={usd(meltableV)} sub={count(meltableN, 'pledge')} />
        <Figure label="Suggested melts" value={usd(suggestedV)} sub={count(suggestedN, 'pledge')} />
        <Figure label="IAE rebuys" value={minus(rebuyV)} sub={count(rebuyN, 'ship')} />
        <Figure label="IAE buy list" value={minus(buyV)} sub={count(buyN, 'ship')} />
        <Figure label="Need insurance" value={insN} sub={insN === 1 ? 'ship is not LTI' : 'ships are not LTI'} />
      </dl>
      <div className="space-y-1">
        <MoneyInput label="Current store credit" cents={credit} onCommit={onCredit} />
        <p className="text-sm text-ink-muted">{creditIsOverride ? 'Your own figure' : 'From your last sync'}</p>
      </div>
    </section>
  )
}

/**
 * The plan's running totals, pinned to the bottom of the screen while the
 * page scrolls: what the planned melts return, what IAE costs, and the store
 * credit left (or how much a card has to cover).
 */
export function TotalsBar({ totals }) {
  const { plannedV, plannedN, rebuyV, buyV, after } = totals
  return (
    <section
      aria-label="Plan totals"
      className="sticky bottom-0 z-20 -mx-4 border-t border-line bg-surface-raised px-4 py-3 sm:mx-0 sm:rounded-t-xl sm:border-x"
    >
      {/* One row on phones too, so the bar stays short: the pledge count waits for sm. */}
      <dl className="grid grid-cols-3 items-start gap-x-3 sm:flex sm:flex-wrap sm:gap-x-8">
        <Figure size="text-base sm:text-lg" label="Planned melts" value={usd(plannedV)} sub={count(plannedN, 'pledge')} subClass="hidden sm:block" />
        <Figure size="text-base sm:text-lg" label="Spent at IAE" value={minus(rebuyV + buyV)} />
        <Figure size="text-base sm:text-lg" label="Credit after" value={creditAfter(after)} sub={after < 0 ? 'card needed' : 'left over'} />
      </dl>
    </section>
  )
}

function Card({ title, note, children }) {
  return (
    <section aria-label={title} className={`${PANEL} min-w-0 space-y-3 p-4`}>
      <h3 className="flex items-baseline justify-between gap-3 text-base font-semibold text-ink">
        <span>{title}</span>
        {note && <span className="text-sm font-normal text-ink-muted">{note}</span>}
      </h3>
      {children}
    </section>
  )
}

/** A line in a summary card; a pledge's line jumps to its card in the ledger. */
function Line({ label, value, onClick }) {
  return (
    <li className="flex items-baseline justify-between gap-3 text-base">
      {onClick
        ? <button type="button" onClick={onClick} className="min-h-11 min-w-0 truncate text-left text-ink underline decoration-line underline-offset-4 hover:decoration-ink">{label}</button>
        : <span className="min-w-0 truncate text-ink">{label}</span>}
      <span className="shrink-0 tabular-nums text-ink-muted">{value}</span>
    </li>
  )
}

const TIER = [['LTI', 'LTI'], ['long', '60 to 120 months'], ['short', 'Under 60 months'], ['none', 'None']]

/** Four summary cards: insurance mix, LTI tokens, redundant pledges, meltable by type. */
export function Insights({ rows, tokens, onJump }) {
  const ships = rows.filter((r) => r.cat === 'Ship')
  const tiers = TIER.map(([k, label]) => ({ key: k, label, n: ships.filter((r) => r.ins.tier === k).length }))
  const nonLti = ships.filter((r) => r.ins.tier !== 'LTI').sort((a, b) => b.value - a.value)
  const redundant = rows.filter((r) => r.suggestion.action === 'melt').sort((a, b) => b.value - a.value)
  const byCat = CATEGORIES.map((c) => {
    const g = rows.filter((r) => r.cat === c && r.meltable && r.value > 0)
    return [c, g.length, g.reduce((a, r) => a + r.value, 0)]
  }).filter(([, n]) => n)
  const orphans = rows.filter((r) => r.flags.includes('ccu-orphan')).length

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      <Card title="Ship insurance" note={count(ships.length, 'ship')}>
        <ShareBars
          label="Ships by insurance"
          items={ships.length ? tiers.filter((t) => t.n).map((t) => ({ key: t.key, label: `${t.label}, ${t.n}`, share: t.n / ships.length })) : []}
        />
        {nonLti.length
          ? <ul className="space-y-1">{nonLti.slice(0, 6).map((r) => <Line key={r.id} label={`${r.current}, ${r.ins.label}`} value={usd(r.value)} onClick={() => onJump(r.id)} />)}</ul>
          : <p className="text-base text-ink-muted">Every ship is LTI.</p>}
      </Card>
      <Card title="LTI tokens" note={tokens.length}>
        {tokens.length
          ? <>
              <ul className="space-y-1">{tokens.map((r) => <Line key={r.id} label={r.current} value={usd(r.value)} onClick={() => onJump(r.id)} />)}</ul>
              <p className="text-sm text-ink-muted">Cheap LTI hulls that were never upgraded (up to $60). Keep them as bases for CCU chains.</p>
            </>
          : <p className="text-base text-ink-muted">No cheap LTI hulls. Keep one before melting LTI ships.</p>}
      </Card>
      <Card title="Redundant" note={`${redundant.length}, ${usd(redundant.reduce((a, r) => a + r.value, 0))}`}>
        {redundant.length
          ? <>
              <ul className="space-y-1">{redundant.slice(0, 8).map((r) => <Line key={r.id} label={r.name.replace(/^(paints|gear|add-ons)\s*-\s*/i, '')} value={usd(r.value)} onClick={() => onJump(r.id)} />)}</ul>
              {redundant.length > 8 && <p className="text-sm text-ink-muted">{redundant.length - 8} more in the ledger.</p>}
            </>
          : <p className="text-base text-ink-muted">Nothing flagged.</p>}
      </Card>
      <Card title="Meltable by type" note={byCat.length}>
        <ul className="space-y-1">{byCat.map(([c, n, v]) => <Line key={c} label={`${c}, ${n}`} value={usd(v)} />)}</ul>
        {orphans > 0 && <p className="text-sm text-ink-muted">{count(orphans, 'CCU')} start from a ship you can’t reach.</p>}
      </Card>
    </div>
  )
}
