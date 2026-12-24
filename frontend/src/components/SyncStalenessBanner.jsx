import React from 'react'
import { useUserSyncStatus } from '../hooks/useAPI'
import { syncAgeDays, isSyncStale, describeSyncAge } from '../lib/syncStaleness'
import LinkButton from '../ui/LinkButton'

/**
 * "Your hangar snapshot is old" nudge for the Fleet and Hangar pages.
 *
 * Melt values, insurance and buy-back state on those pages come from the
 * last extension sync. When that sync is weeks or months old the page is
 * quietly wrong: a ship melted since then still reads as meltable. This
 * says how old the snapshot is and points at the sync page. It renders
 * nothing while loading, on error, for players who have never synced
 * (nothing to be stale), and for a fresh sync.
 *
 * With 2+ RSI accounts it judges each account's own sync and names only the
 * stale ones among `accountIds` (a Set of account ids; null = all accounts).
 */
export default function SyncStalenessBanner({ accountIds = null }) {
  const { data, loading, error } = useUserSyncStatus()
  if (loading || error || !data) return null

  const accounts = data.accounts ?? []
  const multi = accounts.length >= 2

  let message
  if (multi) {
    const stale = accounts.filter(
      (a) => (!accountIds || accountIds.has(a.id)) && isSyncStale(a.synced_at),
    )
    if (stale.length === 0) return null
    message = (
      <>
        {stale.length === 1 ? 'This RSI account has' : 'These RSI accounts have'} not synced recently:{' '}
        {stale.map((a, i) => (
          <React.Fragment key={a.id}>
            {i > 0 && ', '}
            <strong className="font-semibold">{a.name}</strong> ({describeSyncAge(syncAgeDays(a.synced_at))})
          </React.Fragment>
        ))}
        . Melt values, insurance and buy-backs may have changed since.
      </>
    )
  } else {
    const lastSynced = data.last_synced
    if (!isSyncStale(lastSynced)) return null
    const age = describeSyncAge(syncAgeDays(lastSynced))
    message = (
      <>
        Your RSI hangar was last synced <strong className="font-semibold">{age}</strong>.
        {' '}Melt values, insurance and buy-backs may have changed since.
      </>
    )
  }

  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line border-l-4 border-l-accent bg-surface-card p-4">
      <p className="min-w-0 flex-1 text-base text-ink">{message}</p>
      <LinkButton to="/sync-import">Sync now</LinkButton>
    </div>
  )
}
