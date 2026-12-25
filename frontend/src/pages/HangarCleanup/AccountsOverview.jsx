import React from 'react'
import AccountMarker from '../../components/AccountMarker'
import { usd } from '../../lib/hangarCleanup'
import ProcessView from './ProcessView'
import { PANEL } from './ui'

function Figure({ label, children }) {
  return (
    <div className="flex justify-between gap-3 text-base">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="tabular-nums text-ink">{children}</dd>
    </div>
  )
}

/** One account's money: credit, what its melts return, what its buys cost, and any shortfall. */
function AccountCard({ plan, markerAccounts }) {
  return (
    <section aria-label={`${plan.name} in numbers`} className={`${PANEL} min-w-0 space-y-2 p-4`}>
      <div className="flex min-w-0 items-center gap-2">
        <AccountMarker rsiAccountId={plan.accountId} accounts={markerAccounts} variant="cell" />
        <p className="truncate text-base font-semibold text-ink">{plan.name}</p>
      </div>
      <dl className="space-y-1">
        <Figure label="Store credit">{usd(plan.credit)}</Figure>
        <Figure label="Melts">{usd(plan.meltTotal)}</Figure>
        <Figure label="Buys">{plan.buyTotal ? `−${usd(plan.buyTotal)}` : usd(0)}</Figure>
        <Figure label={plan.shortfall > 0 ? 'Shortfall, card needed' : 'Shortfall'}>{usd(plan.shortfall)}</Figure>
      </dl>
    </section>
  )
}

/**
 * The combined view for several selected accounts: each account's money with
 * a reference total, then (in the steps view) one plan per account. Store
 * credit never moves between accounts, so every figure is that account's own
 * and the combined total is only a sum for reference.
 */
export default function AccountsOverview({ plans, totals, markerAccounts, doneByAccount, onToggleDone, showPlans }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" role="group" aria-label="Accounts summary">
        {plans.map((p) => <AccountCard key={p.accountId} plan={p} markerAccounts={markerAccounts} />)}
        <div className={`${PANEL} min-w-0 space-y-2 p-4`}>
          <p className="text-base font-semibold text-ink">Combined credit</p>
          <p className="font-wide text-xl font-semibold tabular-nums text-ink">{usd(totals.credit)}</p>
          <p className="text-sm text-ink-muted">Store credit stays on its own account. This total is for reference only.</p>
        </div>
      </div>
      {showPlans && (
        <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
          {plans.map((p) => (
            <section key={p.accountId} className="min-w-0 space-y-3" aria-label={`Plan for ${p.name}`}>
              <div className="flex items-center gap-2">
                <AccountMarker rsiAccountId={p.accountId} accounts={markerAccounts} variant="cell" />
                <h3 className="font-wide text-lg font-semibold text-ink">{p.name}</h3>
              </div>
              <ProcessView
                plan={p.steps}
                done={doneByAccount[p.accountId] ?? []}
                onToggleDone={(key) => onToggleDone(p.accountId, key)}
                undecidedMelts={0}
                owner={p.name}
              />
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
