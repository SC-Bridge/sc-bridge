import Button from '../../ui/Button'
import { ExtensionLinks } from './ExtensionSection'

const LOOKING = ['idle', 'detecting']
const WORKING = ['collecting', 'uploading']

// What a finished sync brought in, in words.
function syncedLine(result) {
  const parts = []
  if (Number.isFinite(result?.imported)) parts.push(`${result.imported} ships`)
  if (Number.isFinite(result?.buyback_count)) parts.push(`${result.buyback_count} buy-back pledges`)
  if (Number.isFinite(result?.upgrade_count)) parts.push(`${result.upgrade_count} upgrades`)
  return parts.length ? `Synced ${parts.join(', ')}.` : 'Sync finished.'
}

// Sync now, and what the SC Bridge Sync extension is doing. sync is the
// useHangarSync state; onSyncClick opens the choice of what to sync.
export default function SyncSection({ sync, onSyncClick }) {
  const { status } = sync

  if (LOOKING.includes(status)) {
    return <p role="status" className="text-base text-ink-muted">Looking for the SC Bridge Sync extension…</p>
  }

  if (status === 'no-extension') {
    return (
      <div className="space-y-4">
        <p className="max-w-prose text-base text-ink">
          SC Bridge Sync isn’t installed in this browser, or it is turned off. It reads your hangar on the RSI site and sends it here. Install it, then check again.
        </p>
        <ExtensionLinks />
        <Button variant="secondary" onClick={sync.detect}>Check again</Button>
      </div>
    )
  }

  if (WORKING.includes(status)) {
    return (
      <div className="space-y-3">
        <p role="status" className="text-base text-ink">
          {status === 'collecting'
            ? 'Reading your hangar on the RSI site. This can take a minute.'
            : 'Saving your hangar to SC Bridge…'}
        </p>
        {status === 'collecting' && sync.showHangarHint && (
          <div className="space-y-3 rounded-lg border border-line bg-surface-raised p-4">
            <p className="max-w-prose text-base text-ink">
              Still waiting on the extension. It only reads your hangar while your RSI hangar page is open in another tab. Open it and the sync carries on by itself.
            </p>
            <Button variant="secondary" onClick={() => sync.openHangarTab?.()}>Open your RSI hangar</Button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={onSyncClick} disabled={status === 'needs_mapping'}>Sync now</Button>
        {sync.extensionVersion && (
          <span className="text-sm text-ink-muted">{`SC Bridge Sync ${sync.extensionVersion} found`}</span>
        )}
      </div>
      {status === 'complete' && sync.result && (
        <p role="status" className="text-base text-ink">{syncedLine(sync.result)}</p>
      )}
      {status === 'error' && (
        <div role="alert" className="space-y-2">
          <p className="text-base text-ink">{`The sync didn’t finish: ${sync.error || 'something went wrong'}`}</p>
          <Button variant="secondary" onClick={sync.retry}>Try again</Button>
        </div>
      )}
    </div>
  )
}
