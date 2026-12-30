import React, { useMemo, useState } from 'react'
import { usd, IAE_MONTHS } from '../../lib/hangarCleanup'
import Button from '../../ui/Button'
import Checkbox from '../../ui/Checkbox'
import FilterBar from '../../ui/FilterBar'
import SearchField from '../../ui/SearchField'
import Select from '../../ui/Select'
import Tag from '../../ui/Tag'
import { MoneyInput, count, PANEL } from './ui'

export const BUY_PAGE = 50

const SORTS = {
  price: { label: 'Price, highest first', get: (s) => s.pledge_price_cents ?? -1, dir: -1 },
  cheap: { label: 'Price, lowest first', get: (s) => s.pledge_price_cents ?? Infinity, dir: 1 },
  name: { label: 'Name', get: (s) => s.name.toLowerCase(), dir: 1 },
  maker: { label: 'Maker', get: (s) => s.maker, dir: 1 },
  role: { label: 'Role', get: (s) => s.role, dir: 1 },
  auec: { label: 'In-game price, highest first', get: (s) => s.price_auec ?? -1, dir: -1 },
}

/** One ship: tick to add it to the buy list; on the list, its price and what to do after buying. */
function ShipRow({ s, isPicked, owned, price, remelt, onToggle, onPrice, onRemelt }) {
  const facts = [s.maker, s.role].filter(Boolean).join(', ')
  return (
    <li className={`${PANEL} space-y-3 px-4 py-2 ${isPicked ? 'border-ink' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3">
          <Checkbox
            label={<><span className="sr-only">Buy </span><span className="font-semibold">{s.name}</span></>}
            checked={isPicked}
            onChange={(on) => onToggle(s.id, on)}
          />
          {owned && <Tag>Owned</Tag>}
          {facts && <span className="text-sm text-ink-muted">{facts}</span>}
        </div>
        {/* Fixed columns from sm up, so every row puts its prices in the same place (the kit's line-up rule). */}
        <div className="flex flex-wrap items-baseline gap-x-4 tabular-nums sm:flex-nowrap">
          <p data-column="store" className="text-base text-ink sm:w-24 sm:shrink-0 sm:text-right">{usd(s.pledge_price_cents)}</p>
          <p data-column="game" className="text-sm text-ink-muted sm:w-52 sm:shrink-0 sm:text-right">
            {s.price_auec ? `${Number(s.price_auec).toLocaleString('en-US')} aUEC in game` : 'No in-game price'}
          </p>
        </div>
      </div>
      {isPicked && (
        <div className="flex flex-wrap items-end gap-3 pb-2">
          <MoneyInput label={<>Price<span className="sr-only"> for {s.name}</span></>} cents={price} onCommit={(c) => onPrice(s.id, c == null || c === s.pledge_price_cents ? null : c)} />
          <Select
            label={<>After buying<span className="sr-only"> {s.name}</span></>}
            value={remelt ? 'remelt' : 'keep'}
            onChange={(v) => onRemelt(s.id, v === 'remelt')}
            options={[{ value: 'keep', label: 'Buy and keep' }, { value: 'remelt', label: 'Buy and immediately remelt for buyback token' }]}
          />
        </div>
      )}
    </li>
  )
}

/**
 * Every pledgeable ship with its RSI store price, to plan IAE purchases.
 * Ticked ships come off "Credit after" and appear in the step-by-step plan.
 * Shows 50 at a time.
 */
export default function BuyList({ catalog, owned, buys, remelts, onToggle, onPrice, onRemelt }) {
  const [q, setQ] = useState('')
  const [maker, setMaker] = useState('')
  const [hideOwned, setHideOwned] = useState(false)
  const [listOnly, setListOnly] = useState(false)
  const [sort, setSort] = useState('price')
  const [shown, setShown] = useState(BUY_PAGE)

  const ships = useMemo(() => catalog.list.filter((s) => s.pledgeable && s.pledge_price_cents != null), [catalog])
  const makers = useMemo(() => [...new Set(ships.map((s) => s.maker).filter(Boolean))].sort(), [ships])
  const picked = Object.keys(buys)
  const priceOf = (s) => (buys[s.id] != null ? buys[s.id] : s.pledge_price_cents)
  const total = picked.reduce((a, id) => { const s = catalog.byId.get(Number(id)); return a + ((buys[id] ?? s?.pledge_price_cents) || 0) }, 0)
  const remeltCount = picked.filter((id) => remelts[id]).length

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const { get, dir } = SORTS[sort]
    return ships
      .filter((s) => (!listOnly || s.id in buys) && (!hideOwned || !owned.has(s.id)) && (!maker || s.maker === maker))
      .filter((s) => !needle || `${s.name} ${s.maker} ${s.role}`.toLowerCase().includes(needle))
      .sort((a, b) => { const x = get(a), y = get(b); return (x > y ? 1 : x < y ? -1 : 0) * dir || a.name.localeCompare(b.name) })
  }, [ships, q, maker, hideOwned, listOnly, buys, owned, sort])
  const listKey = `${q}|${maker}|${hideOwned}|${listOnly}|${sort}`
  const [lastKey, setLastKey] = useState(listKey)
  if (lastKey !== listKey) { setLastKey(listKey); setShown(BUY_PAGE) }
  const rest = visible.length - shown

  return (
    <section className="space-y-4" aria-labelledby="hc-buy">
      <div className="space-y-1">
        <h2 id="hc-buy" className="font-wide text-xl font-semibold text-ink">Buy at IAE</h2>
        <p className="max-w-prose text-base text-ink-muted">
          {picked.length
            ? <>Buy list: {count(picked.length, 'ship')}, {usd(total)}{remeltCount > 0 && `, ${remeltCount} to remelt for a buyback token`}.</>
            : 'Tick ships to plan IAE purchases. Their cost comes off "Credit after".'}
        </p>
      </div>
      <SearchField label="Search ships" placeholder="Ship, maker or role" value={q} onChange={setQ} className="max-w-md" />
      <FilterBar
        activeCount={(maker ? 1 : 0) + (hideOwned ? 1 : 0) + (listOnly ? 1 : 0)}
        filters={(
          <>
            <Select label="Maker" value={maker} onChange={setMaker} options={[{ value: '', label: 'All makers' }, ...makers.map((m) => ({ value: m, label: m }))]} />
            <Checkbox label="Hide ships I own" checked={hideOwned} onChange={setHideOwned} />
            <Checkbox label="Buy list only" checked={listOnly} onChange={setListOnly} />
          </>
        )}
        sort={<Select label="Sort ships" value={sort} onChange={setSort} options={Object.entries(SORTS).map(([k, s]) => ({ value: k, label: s.label }))} />}
      />
      {visible.length === 0
        ? <p className="text-base text-ink-muted">No ships match.</p>
        : (
          <ul aria-label="Ships to buy at IAE" className="space-y-2">
            {visible.slice(0, shown).map((s) => (
              <ShipRow
                key={s.id}
                s={s}
                isPicked={s.id in buys}
                owned={owned.has(s.id)}
                price={priceOf(s)}
                remelt={!!remelts[s.id]}
                onToggle={onToggle}
                onPrice={onPrice}
                onRemelt={onRemelt}
              />
            ))}
          </ul>
        )}
      {rest > 0 && <Button variant="secondary" onClick={() => setShown((n) => n + BUY_PAGE)}>{`Show ${Math.min(rest, BUY_PAGE)} more`}</Button>}
      <p className="max-w-prose text-sm text-ink-muted">
        The price is RSI’s current store price, before tax. IAE prices and which ships are offered change by day, so edit the price on anything in your buy list.
        Standalone ships bought during IAE have usually come with {IAE_MONTHS}-month insurance.
        “Buy and immediately remelt” puts the ship in Buy Back Pledges at the price you paid and returns that price as store credit. The in-game price is SC Bridge’s aUEC price, shown only where a shop is known to sell the ship.
      </p>
    </section>
  )
}
