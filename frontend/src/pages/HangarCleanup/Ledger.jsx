import React, { useEffect, useMemo, useState } from 'react'
import { displayName, roleOf, FLAGS, CATEGORIES, IAE_MONTHS, REBUY_DECISIONS } from '../../lib/hangarCleanup'
import Button from '../../ui/Button'
import Checkbox from '../../ui/Checkbox'
import FilterBar from '../../ui/FilterBar'
import Pill from '../../ui/Pill'
import SearchField from '../../ui/SearchField'
import Select from '../../ui/Select'
import PledgeCard, { canRebuy } from './PledgeCard'
import { DECISIONS, count } from './ui'

/**
 * Apply one decision to every pledge the filters currently show. The second
 * click confirms, because it overwrites whatever those pledges were set to.
 */
function BulkDecide({ visible, onDecideMany }) {
  const [choice, setChoice] = useState('none')
  const [confirm, setConfirm] = useState(false)
  const decision = choice === 'clear' ? null : choice
  const targets = useMemo(
    () => (choice === 'none' ? [] : visible.filter((r) => !REBUY_DECISIONS.has(choice) || canRebuy(r))),
    [visible, choice],
  )
  const skipped = choice === 'none' ? 0 : visible.length - targets.length
  const label = DECISIONS.find(([v]) => v === (decision ?? ''))?.[1]
  const key = targets.map((r) => r.id).join(',')

  // A changed filter or choice means a different set: ask again.
  useEffect(() => { setConfirm(false) }, [key, choice])
  useEffect(() => {
    if (!confirm) return undefined
    const t = setTimeout(() => setConfirm(false), 5000)
    return () => clearTimeout(t)
  }, [confirm])

  const apply = () => {
    if (!confirm) { setConfirm(true); return }
    onDecideMany(targets.map((r) => r.id), decision)
    setConfirm(false)
    setChoice('none')
  }
  const n = targets.length

  return (
    <div className="flex flex-wrap items-end gap-3">
      <Select
        label="Decision for all shown pledges"
        value={choice}
        onChange={setChoice}
        options={[{ value: 'none', label: 'Choose…' }, ...DECISIONS.map(([v, l]) => ({ value: v || 'clear', label: l }))]}
      />
      <Button variant={confirm ? 'primary' : 'secondary'} disabled={n === 0} onClick={apply}>
        {confirm ? `Click again to set ${count(n, 'pledge')} to ${label}` : `Apply to ${n} shown`}
      </Button>
      {skipped > 0 && <p className="basis-full text-sm text-ink-muted">{skipped} shown {skipped === 1 ? 'pledge is not a ship' : 'pledges are not ships'} and will be skipped.</p>}
    </div>
  )
}

const SORTS = {
  value: { label: 'Melt value, highest first', get: (r) => r.value, dir: -1 },
  name: { label: 'Name', get: (r) => displayName(r).toLowerCase(), dir: 1 },
  role: { label: 'Role', get: (r) => roleOf(r) || '~', dir: 1 },
  cat: { label: 'Type', get: (r) => r.cat, dir: 1 },
  ins: { label: 'Insurance, longest first', get: (r) => (r.cat === 'Ship' ? r.ins.rank : -1), dir: -1 },
  base: { label: 'CCU’d from', get: (r) => r.base || '~', dir: 1 },
}

/**
 * Every pledge as a card: filters, a decision per pledge, and details that
 * open under it. `giftTargets` (the user's accounts) adds "Gift to…" choices
 * on giftable pledges; `markerAccounts` marks each card with its account.
 */
export default function Ledger({ rows, decisions, onDecide, onDecideMany, open, onToggle, giftTargets = null, markerAccounts = null }) {
  const [q, setQ] = useState('')
  const [meltOnly, setMeltOnly] = useState(true)
  const [cats, setCats] = useState(new Set())
  const [flag, setFlag] = useState('')
  const [sort, setSort] = useState('value')

  const base = useMemo(() => rows.filter((r) => !meltOnly || (r.meltable && r.value > 0)), [rows, meltOnly])
  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const v = base.filter((r) => {
      if (cats.size && !cats.has(r.cat)) return false
      if (flag && !r.flags.includes(flag)) return false
      if (needle && ![r.name, r.current, r.base, roleOf(r), ...r.items.map((i) => i.title)].join(' ').toLowerCase().includes(needle)) return false
      return true
    })
    const { get, dir } = SORTS[sort]
    return v.sort((a, b) => { const x = get(a), y = get(b); return (x > y ? 1 : x < y ? -1 : 0) * dir || b.value - a.value })
  }, [base, q, cats, flag, sort])

  const toggleCat = (c) => setCats((s) => { const n = new Set(s); n.has(c) ? n.delete(c) : n.add(c); return n })
  const flagOptions = Object.entries(FLAGS)
    .map(([k, f]) => [k, f.label, base.filter((r) => r.flags.includes(k)).length])
    .filter(([k, , n]) => n || k === flag)
  const activeCount = (meltOnly ? 0 : 1) + (flag ? 1 : 0)

  return (
    <section className="space-y-4" id="ledger" aria-labelledby="hc-ledger">
      <div className="space-y-1">
        <h2 id="hc-ledger" className="font-wide text-xl font-semibold text-ink">Ledger</h2>
        <p className="max-w-prose text-base text-ink-muted">Every pledge, with a suggestion. Choose a decision on each one; the totals bar keeps count.</p>
      </div>
      <SearchField label="Search pledges" placeholder="Ship, pledge, role or item" value={q} onChange={setQ} className="max-w-md" />
      <div role="group" aria-label="Pledge type" className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => {
          const n = base.filter((r) => r.cat === c).length
          return n ? <Pill key={c} selected={cats.has(c)} onClick={() => toggleCat(c)}>{c} <span className="text-ink-muted">{n}</span></Pill> : null
        })}
      </div>
      <FilterBar
        activeCount={activeCount}
        filters={(
          <>
            <Select label="Flag" value={flag} onChange={setFlag} options={[{ value: '', label: 'Any flag' }, ...flagOptions.map(([k, l, n]) => ({ value: k, label: `${l} (${n})` }))]} />
            <Checkbox label="Meltable only" checked={meltOnly} onChange={setMeltOnly} />
          </>
        )}
        sort={<Select label="Sort pledges" value={sort} onChange={setSort} options={Object.entries(SORTS).map(([k, s]) => ({ value: k, label: s.label }))} />}
      />
      <BulkDecide visible={visible} onDecideMany={onDecideMany} />
      <p className="text-sm text-ink-muted" aria-live="polite">
        {visible.length === base.length ? count(base.length, 'pledge') : `${visible.length} of ${count(base.length, 'pledge')} shown`}
      </p>
      {visible.length === 0
        ? <p className="text-base text-ink-muted">No pledges match these filters.</p>
        : (
          <ul aria-label="Pledges" className="space-y-3">
            {visible.map((r) => (
              <PledgeCard
                key={r.id}
                r={r}
                d={decisions[r.id]}
                decisions={decisions}
                onDecide={onDecide}
                isOpen={open.has(r.id)}
                onToggle={() => onToggle(r.id)}
                giftTargets={giftTargets}
                markerAccounts={markerAccounts}
                hideNotMeltable={meltOnly}
              />
            ))}
          </ul>
        )}
      <p className="max-w-prose text-sm text-ink-muted">
        Melt value is what RSI returns as store credit. Warbond pledges melt for what you paid, but buying back with credit costs the standard price.
        Melting a CCU’d LTI ship returns its full value and loses the LTI on its base hull. “Melt, rebuy at IAE” assumes a standalone ship with {IAE_MONTHS}-month insurance.
      </p>
    </section>
  )
}
