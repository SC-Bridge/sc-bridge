import DataTable from '../../ui/DataTable'
import { accountColor } from '../../lib/accounts'
import { lastSyncLine, syncDate, syncedSummary } from './syncFacts'

const ACCOUNT_COLUMNS = [
  { key: 'account', label: 'Account' },
  { key: 'synced', label: 'Last synced' },
  { key: 'ships', label: 'Ships', align: 'right' },
  { key: 'pledges', label: 'Pledges', align: 'right' },
  { key: 'buybacks', label: 'Buy-backs', align: 'right' },
]

// Each RSI account's own last sync and counts, shown with 2+ accounts.
function accountRows(accounts) {
  return accounts.map((a, i) => ({
    key: a.id,
    account: (
      <span className="inline-flex items-center gap-2">
        <span
          data-testid="account-dot"
          aria-hidden="true"
          className="inline-block h-3 w-3 shrink-0 rounded-full"
          style={{ backgroundColor: accountColor(a, i) }}
        />
        {a.name}
      </span>
    ),
    synced: syncDate(a.synced_at) ?? 'Never',
    ships: a.ship_count,
    pledges: a.pledge_count,
    buybacks: a.buyback_count,
  }))
}

// The first thing on the page: when the hangar was last synced, how long ago,
// and what SC Bridge holds from it. With 2+ RSI accounts (and the
// multiAccount flag) each account's own sync follows in a table.
export default function SyncDataSection({ syncStatus, multiAccount = false }) {
  const last = lastSyncLine(syncStatus?.last_synced)
  const summary = syncedSummary(syncStatus)
  const accounts = syncStatus?.accounts ?? []
  const showAccounts = multiAccount && accounts.length >= 2

  return (
    <div className="space-y-4">
      {last ? (
        <p className="flex flex-wrap items-baseline gap-x-2 font-wide text-xl font-semibold text-ink">
          <span>Last synced</span>
          <span>{last.when}</span>
          {last.age && <span className="text-base font-normal text-ink-muted">{`(${last.age})`}</span>}
        </p>
      ) : (
        <p className="font-wide text-xl font-semibold text-ink">You haven’t synced your hangar yet.</p>
      )}
      {summary && <p className="text-base text-ink-muted">{`SC Bridge holds ${summary}.`}</p>}
      {showAccounts && <DataTable label="Sync by RSI account" columns={ACCOUNT_COLUMNS} rows={accountRows(accounts)} />}
    </div>
  )
}
