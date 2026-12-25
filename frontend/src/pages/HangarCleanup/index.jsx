import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Upload, RotateCcw } from 'lucide-react'
import {
  useHangarCleanup, useShips, useStatus, useRsiAccounts, saveCleanupDecision, saveCleanupDecisions, saveCleanupBuy, saveCleanupBuyRemelt, removeCleanupBuy,
  saveCleanupState, resetCleanup,
} from '../../hooks/useAPI'
import SyncStalenessBanner from '../../components/SyncStalenessBanner'
import AccountFilter from '../../components/AccountFilter'
import useAccountFilter from '../../hooks/useAccountFilter'
import Button from '../../ui/Button'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LinkButton from '../../ui/LinkButton'
import LoadingState from '../../ui/LoadingState'
import PageHeader from '../../ui/PageHeader'
import Segmented from '../../ui/Segmented'
import { makeCatalog, normaliseExport, analyse, planAccounts, rebuyPrice, buildSteps, MELT_DECISIONS, REBUY_DECISIONS } from '../../lib/hangarCleanup'
import { Totals, TotalsBar, Insights } from './Overview'
import Ledger from './Ledger'
import BuyList from './BuyList'
import ProcessView from './ProcessView'
import AccountsOverview from './AccountsOverview'

/** "22 Dec 2026, 9:02 pm" in the reader's own time. */
const syncedText = (iso) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })

const EMPTY_PLAN = { decisions: {}, buys: {}, remelts: {}, creditOverride: null, done: [] }

/** A decision with no gift target carries no gift key, so ungifted requests keep their old shape. */
function withoutNullGift(d) {
  const { gift_to_account_id: target, ...rest } = d
  return target == null ? rest : d
}

/** Server payload → the plan shape the page edits. */
function planFromServer(data) {
  if (!data) return EMPTY_PLAN
  return {
    decisions: Object.fromEntries(Object.entries(data.decisions ?? {}).map(([id, d]) => [id, withoutNullGift(d)])),
    buys: Object.fromEntries((data.buys ?? []).map((b) => [b.vehicle_id, b.price_cents ?? null])),
    // Buy-list ships to melt straight after purchase (buy-back token plan).
    remelts: Object.fromEntries((data.buys ?? []).filter((b) => b.remelt).map((b) => [b.vehicle_id, true])),
    creditOverride: data.state?.credit_override_cents ?? null,
    done: data.state?.done_steps ?? [],
  }
}

/** Each selected account's own ticked steps, keyed by account id. */
function doneFromServer(data) {
  return Object.fromEntries((data?.accounts ?? []).map((a) => [a.id, a.done_steps ?? []]))
}

/** A buy-list row as the plan builder wants it: named, priced (own price, else the store price). */
function resolveBuy(b, catalog) {
  const s = catalog.byId.get(Number(b.vehicle_id))
  return { vehicle_id: Number(b.vehicle_id), name: s?.name ?? `Ship #${b.vehicle_id}`, price_cents: b.price_cents ?? s?.pledge_price_cents ?? null, remelt: !!b.remelt }
}

/** Drop a decision row once it says nothing, matching the server's delete-when-empty rule. */
function cleanDecision(d) {
  return d && (d.decision || d.buy_ingame || d.iae_price_cents != null) ? d : null
}

export default function HangarCleanup() {
  const { data: appStatus } = useStatus()
  const { data: rsiAccountsData } = useRsiAccounts({ skip: !appStatus?.features?.multiAccount })
  const rsiAccounts = rsiAccountsData?.accounts
  const accountFilter = useAccountFilter(rsiAccounts)
  // Which accounts the page loads. Inactive (flag off or one account): no query, as before.
  const query = accountFilter.active ? `?accounts=${accountFilter.apiParam}` : ''
  const { data, loading, error, refetch } = useHangarCleanup(query)
  const { data: shipsData } = useShips()
  const [searchParams, setSearchParams] = useSearchParams()
  const view = searchParams.get('view') === 'steps' ? 'steps' : 'plan'

  // A loaded export file is analysed locally and never saved to the account.
  const [fileModel, setFileModel] = useState(null)
  const [fileError, setFileError] = useState('')
  const [syncedPlan, setSyncedPlan] = useState(EMPTY_PLAN)
  const [filePlan, setFilePlan] = useState(EMPTY_PLAN)
  const [saveError, setSaveError] = useState('')
  const [open, setOpen] = useState(new Set())
  const [confirmReset, setConfirmReset] = useState(false)
  const [doneByAccount, setDoneByAccount] = useState({})
  const fileInput = useRef(null)

  // The query the plan on screen was loaded for. useAPI keeps the previous data
  // while a new path loads (and after an error), so a write is only allowed once
  // the data shown belongs to the query now selected.
  const [loadedQuery, setLoadedQuery] = useState(null)
  const appliedRef = useRef(null)
  const queryRef = useRef(query)
  queryRef.current = query
  useEffect(() => {
    if (loading || error || !data || appliedRef.current === data) return
    appliedRef.current = data
    setSyncedPlan(planFromServer(data))
    setDoneByAccount(doneFromServer(data))
    setLoadedQuery(queryRef.current)
  }, [data, loading, error])
  useEffect(() => { if (error) console.error('Hangar cleanup: the hangar did not load', error) }, [error])

  const catalog = useMemo(() => makeCatalog(Array.isArray(shipsData) ? shipsData : shipsData?.ships ?? []), [shipsData])
  const isFile = fileModel != null
  const canWrite = isFile || loadedQuery === query
  // Account UI only shows for a synced hangar with the filter active.
  const accountsActive = accountFilter.active && !isFile
  const multi = accountsActive && accountFilter.selectedIds.size > 1
  const writeAccountId = accountsActive && accountFilter.selectedIds.size === 1 ? [...accountFilter.selectedIds][0] : null
  const acctArgs = writeAccountId != null ? [writeAccountId] : []
  const acctBody = writeAccountId != null ? { rsi_account_id: writeAccountId } : {}
  const plan = isFile ? filePlan : syncedPlan
  const setPlan = isFile ? setFilePlan : setSyncedPlan
  // Handlers compute the next value from this, so what we save is what we show
  // (a setState updater may run after the handler returns).
  const planRef = useRef(plan)
  planRef.current = plan

  const model = useMemo(() => {
    if (fileModel) return fileModel
    if (!data) return null
    return { source: 'synced', synced_at: data.synced_at, store_credit_cents: data.store_credit_cents, pledges: data.pledges ?? [], buybacks: data.buybacks ?? [] }
  }, [fileModel, data])

  // Saves go to the account in synced mode only; the local state is the source of truth for the page.
  const persist = useCallback(async (fn) => {
    if (isFile) return
    try { await fn(); setSaveError('') } catch (e) { setSaveError(`Couldn’t save: ${e.message}. Your change shows here but isn’t stored yet.`) }
  }, [isFile])

  const onDecide = useCallback((id, patch) => {
    if (!canWrite) return
    const blank = { decision: null, buy_ingame: false, iae_price_cents: null }
    const next = { ...blank, ...planRef.current.decisions[id], ...patch }
    if (next.decision !== 'gift') delete next.gift_to_account_id
    const merged = cleanDecision(next)
    setPlan((p) => {
      const decisions = { ...p.decisions }
      if (merged) decisions[id] = merged
      else delete decisions[id]
      return { ...p, decisions }
    })
    persist(() => saveCleanupDecision(id, merged ?? blank))
  }, [setPlan, persist, canWrite])

  // One decision for many pledges (the ledger's "apply to all shown"). Each
  // pledge keeps its own in-game flag and IAE price, as the bulk route does.
  const onDecideMany = useCallback((ids, decision) => {
    if (!ids.length || !canWrite) return
    const blank = { decision: null, buy_ingame: false, iae_price_cents: null }
    setPlan((p) => {
      const decisions = { ...p.decisions }
      for (const id of ids) {
        const merged = cleanDecision({ ...blank, ...decisions[id], decision })
        if (merged) decisions[id] = merged
        else delete decisions[id]
      }
      return { ...p, decisions }
    })
    persist(() => saveCleanupDecisions(ids, decision))
  }, [setPlan, persist, canWrite])

  const onToggleBuy = useCallback((vehicleId, on) => {
    if (!canWrite) return
    setPlan((p) => {
      const buys = { ...p.buys }
      const remelts = { ...p.remelts }
      if (on) buys[vehicleId] = null
      else { delete buys[vehicleId]; delete remelts[vehicleId] }
      return { ...p, buys, remelts }
    })
    persist(() => (on ? saveCleanupBuy(vehicleId, null, ...acctArgs) : removeCleanupBuy(vehicleId, ...acctArgs)))
  }, [setPlan, persist, canWrite, writeAccountId])

  const onBuyPrice = useCallback((vehicleId, cents) => {
    if (!canWrite) return
    setPlan((p) => ({ ...p, buys: { ...p.buys, [vehicleId]: cents } }))
    persist(() => saveCleanupBuy(vehicleId, cents, ...acctArgs))
  }, [setPlan, persist, canWrite, writeAccountId])

  const onBuyRemelt = useCallback((vehicleId, on) => {
    if (!canWrite) return
    setPlan((p) => {
      const remelts = { ...p.remelts }
      if (on) remelts[vehicleId] = true
      else delete remelts[vehicleId]
      return { ...p, remelts }
    })
    persist(() => saveCleanupBuyRemelt(vehicleId, on, ...acctArgs))
  }, [setPlan, persist, canWrite, writeAccountId])

  const onCredit = useCallback((cents) => {
    if (!canWrite) return
    setPlan((p) => ({ ...p, creditOverride: cents }))
    persist(() => saveCleanupState({ credit_override_cents: cents, ...acctBody }))
  }, [setPlan, persist, canWrite, writeAccountId])

  const onToggleDone = useCallback((key) => {
    if (!canWrite) return
    const cur = planRef.current.done
    const done = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]
    setPlan((p) => ({ ...p, done }))
    persist(() => saveCleanupState({ done_steps: done, ...acctBody }))
  }, [setPlan, persist, canWrite, writeAccountId])

  // Several accounts selected: each plan ticks its own list and saves it for that account only.
  const doneRef = useRef(doneByAccount)
  doneRef.current = doneByAccount
  const onToggleAccountDone = useCallback((accountId, key) => {
    if (!canWrite) return
    const cur = doneRef.current[accountId] ?? []
    const done = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]
    setDoneByAccount((d) => ({ ...d, [accountId]: done }))
    persist(() => saveCleanupState({ done_steps: done, rsi_account_id: accountId }))
  }, [persist, canWrite])

  const onReset = useCallback(async () => {
    if (!canWrite) return
    if (!confirmReset) { setConfirmReset(true); setTimeout(() => setConfirmReset(false), 4000); return }
    setConfirmReset(false)
    setPlan(EMPTY_PLAN)
    setDoneByAccount({})
    persist(() => resetCleanup(...(accountsActive ? [accountFilter.apiParam] : [])))
  }, [confirmReset, setPlan, persist, canWrite, accountsActive, accountFilter.apiParam])

  const loadFile = useCallback((file) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const json = JSON.parse(reader.result)
        setFileModel(normaliseExport(json, catalog))
        setFilePlan(EMPTY_PLAN)
        setOpen(new Set())
        setFileError('')
      } catch (e) {
        setFileError(e instanceof SyntaxError ? 'That file isn’t valid JSON. Load the file the SC Bridge extension exported (sc-bridge-hangar-YYYY-MM-DD.json).' : e.message)
      }
    }
    reader.readAsText(file)
  }, [catalog])

  const setView = (v) => setSearchParams((prev) => { if (v === 'steps') prev.set('view', 'steps'); else prev.delete('view'); return prev })
  const onToggleRow = (id) => setOpen((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const onJump = (id) => {
    setOpen((s) => new Set(s).add(id))
    setTimeout(() => document.getElementById(`hc-row-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50)
  }

  const credit = plan.creditOverride ?? model?.store_credit_cents ?? 0
  const buyList = useMemo(
    () => Object.entries(plan.buys).map(([id, price]) => resolveBuy({ vehicle_id: id, price_cents: price, remelt: plan.remelts[id] }, catalog)),
    [plan.buys, plan.remelts, catalog],
  )

  // With the account filter on, plans are built per account (the one selected
  // account uses the page's own buy list and credit, since those are editable).
  const planned = useMemo(() => {
    const list = data?.accounts
    if (!accountsActive || !model || !list?.length) return null
    return planAccounts({
      model,
      accounts: list.map((a) => ({ ...a, buys: multi ? (a.buys ?? []).map((b) => resolveBuy(b, catalog)) : buyList })),
      allAccounts: data.all_accounts,
      incomingGifts: data.incoming_gifts,
      decisions: plan.decisions,
      catalog,
      creditOverrides: multi ? undefined : { [list[0].id]: credit },
    })
  }, [accountsActive, multi, model, data, plan.decisions, catalog, buyList, credit])
  const analysis = useMemo(() => planned?.analysis ?? (model ? analyse(model) : { rows: [], tokens: [] }), [planned, model])
  const { rows, tokens } = analysis
  const owned = useMemo(() => new Set(rows.flatMap((r) => r.ships.map((s) => s.vehicle_id))), [rows])

  const totals = useMemo(() => {
    const d = (r) => plan.decisions[r.id]
    const meltable = rows.filter((r) => r.meltable && r.value > 0)
    const suggested = meltable.filter((r) => r.suggestion.action === 'melt' || (d(r)?.buy_ingame && r.cat !== 'CCU'))
    const planned = rows.filter((r) => MELT_DECISIONS.has(d(r)?.decision))
    const rebuys = rows.filter((r) => REBUY_DECISIONS.has(d(r)?.decision))
    const sum = (list, f) => list.reduce((a, x) => a + (f(x) || 0), 0)
    const plannedV = sum(planned, (r) => r.value)
    const rebuyV = sum(rebuys, (r) => rebuyPrice(r, plan.decisions).cents)
    const buyV = sum(buyList, (b) => b.price_cents)
    // A remelted purchase returns its price as store credit.
    const remeltV = sum(rebuys.filter((r) => d(r).decision === 'iae-remelt'), (r) => rebuyPrice(r, plan.decisions).cents)
      + sum(buyList.filter((b) => b.remelt), (b) => b.price_cents)
    return {
      meltableV: sum(meltable, (r) => r.value), meltableN: meltable.length,
      suggestedV: sum(suggested, (r) => r.value), suggestedN: suggested.length,
      plannedV, plannedN: planned.length, rebuyV, rebuyN: rebuys.length, buyV, buyN: buyList.length,
      after: credit + plannedV - rebuyV - buyV + remeltV,
      insN: rows.filter((r) => r.suggestion.action === 'ins').length,
    }
  }, [rows, plan.decisions, buyList, credit])

  const steps = useMemo(
    () => (planned && !multi && planned.plans[0] ? planned.plans[0].steps : buildSteps({ rows, decisions: plan.decisions, buys: buyList, credit, catalog })),
    [planned, multi, rows, plan.decisions, buyList, credit, catalog],
  )
  const undecidedMelts = rows.filter((r) => !plan.decisions[r.id]?.decision && r.suggestion.action === 'melt').length
  const actionCount = Object.values(plan.decisions).filter((x) => x.decision && x.decision !== 'keep').length + buyList.length

  // The filter stays on screen while a selection loads or fails, so it can be changed again.
  const filterBar = accountsActive ? <AccountFilter accounts={rsiAccounts} filter={accountFilter} /> : null
  const header = (
    <PageHeader
      title="Hangar cleanup"
      description="What to melt, what to keep, what needs better insurance and what to buy at IAE."
      actions={model && (
        <Segmented
          label="Show the cleanup as"
          options={[{ value: 'plan', label: 'Plan' }, { value: 'steps', label: 'Step by step' }]}
          value={view}
          onChange={setView}
        />
      )}
    />
  )
  if (loading && !fileModel) return <div className="space-y-6">{header}{filterBar}<LoadingState label="Loading your hangar" /></div>
  if (error && !fileModel) return <div className="space-y-6">{header}{filterBar}<ErrorState title="Your hangar didn’t load" description="Check your connection, then try again." onRetry={refetch} /></div>

  const noSync = !isFile && !(data?.pledges?.length)

  return (
    <div className="space-y-6">
      {header}

      <div className="flex flex-wrap items-center gap-3">
        {isFile ? (
          <>
            <p className="text-base text-ink">Viewing an export file{fileModel.owner ? ` for ${fileModel.owner}` : ''}. Decisions here aren’t saved.</p>
            <Button variant="secondary" onClick={() => { setFileModel(null); setOpen(new Set()) }}>Back to my synced hangar</Button>
          </>
        ) : (
          <p className="max-w-prose text-base text-ink-muted">
            Your synced hangar{data?.synced_at ? `, last synced ${syncedText(data.synced_at)}` : ''}. Decisions save to your account.
            {view === 'plan' && actionCount > 0 && ` ${actionCount} action${actionCount > 1 ? 's' : ''} planned.`}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <input ref={fileInput} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { loadFile(e.target.files?.[0]); e.target.value = '' }} />
          <Button variant="quiet" onClick={() => fileInput.current?.click()}><Upload aria-hidden="true" className="h-5 w-5" />Load export file</Button>
          {!noSync && (
            <Button variant={confirmReset ? 'primary' : 'quiet'} onClick={onReset} disabled={!canWrite}>
              <RotateCcw aria-hidden="true" className="h-5 w-5" />{confirmReset ? (multi ? `Reset Hangar Cleanup for ${accountFilter.selectedIds.size} accounts?` : 'Click again to clear all decisions') : 'Reset decisions'}
            </Button>
          )}
        </div>
      </div>
      {filterBar}
      {fileError && <p className="text-base font-semibold text-ink" role="alert">{fileError}</p>}
      {saveError && <p className="text-base font-semibold text-ink" role="alert">{saveError}</p>}
      {!isFile && !noSync && <SyncStalenessBanner />}

      {noSync ? (
        <EmptyState
          title="No synced hangar yet"
          description="Sync your RSI hangar with the SC Bridge extension, or load an export file above."
          action={<LinkButton to="/sync-import" variant="primary">Go to Sync & Import</LinkButton>}
        />
      ) : (
        // A disabled fieldset disables every control inside it until the data shown matches the selection.
        <fieldset disabled={!canWrite} className="m-0 min-w-0 space-y-8 border-0 p-0">
          {multi && planned ? (
            <AccountsOverview
              plans={planned.plans}
              totals={planned.totals}
              markerAccounts={rsiAccounts}
              doneByAccount={doneByAccount}
              onToggleDone={onToggleAccountDone}
              showPlans={view === 'steps'}
            />
          ) : (
            <Totals totals={totals} credit={credit} creditIsOverride={plan.creditOverride != null} onCredit={onCredit} />
          )}
          {view === 'steps' ? (
            !multi && <ProcessView plan={steps} done={plan.done} onToggleDone={onToggleDone} undecidedMelts={undecidedMelts} />
          ) : (
            <>
              <Insights rows={rows} tokens={tokens} onJump={onJump} />
              <Ledger
                rows={rows}
                decisions={plan.decisions}
                onDecide={onDecide}
                onDecideMany={onDecideMany}
                open={open}
                onToggle={onToggleRow}
                giftTargets={accountsActive ? data?.all_accounts ?? null : null}
                markerAccounts={multi ? rsiAccounts : null}
              />
              {multi
                ? <p className="text-base text-ink-muted">Choose a single account to edit its IAE buy list and store credit.</p>
                : <BuyList catalog={catalog} owned={owned} buys={plan.buys} remelts={plan.remelts} onToggle={onToggleBuy} onPrice={onBuyPrice} onRemelt={onBuyRemelt} />}
            </>
          )}
          {!multi && <TotalsBar totals={totals} />}
        </fieldset>
      )}
    </div>
  )
}
