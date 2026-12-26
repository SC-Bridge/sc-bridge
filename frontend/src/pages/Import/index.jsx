import { useEffect, useRef, useState } from 'react'
import { useStatus, usePreferences, setPreferences, useUserSyncStatus, deleteSyncData } from '../../hooks/useAPI'
import useHangarSync, { SYNC_CATEGORIES } from '../../hooks/useHangarSync'
import PageHeader from '../../ui/PageHeader'
import Button from '../../ui/Button'
import Checkbox from '../../ui/Checkbox'
import Dialog from '../../ui/Dialog'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import SyncMappingDialog from './SyncMappingDialog'
import SyncSection from './SyncSection'
import SyncDataSection from './SyncDataSection'
import CharacterBackup from './CharacterBackup'
import LegacyImport from './LegacyImport'
import ExtensionSection from './ExtensionSection'

const defaultCategories = () =>
  Object.fromEntries(Object.entries(SYNC_CATEGORIES).map(([k, v]) => [k, v.default]))

function Section({ title, children }) {
  return (
    <section className="space-y-4">
      <h2 className="font-wide text-xl font-semibold text-ink">{title}</h2>
      {children}
    </section>
  )
}

// What to sync, ticked before the sync starts.
function SyncChoices({ open, onOpenChange, categories, setCategories, onStart }) {
  const none = !Object.values(categories).some(Boolean)
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="What to sync" description="Choose what to bring in from your RSI account." sheetOnPhone>
      <ul className="space-y-2">
        {Object.entries(SYNC_CATEGORIES).map(([key, cat]) => (
          <li key={key}>
            <Checkbox
              label={cat.label}
              checked={!!categories[key]}
              onChange={(checked) => setCategories((prev) => ({ ...prev, [key]: checked }))}
            />
            <p className="pl-8 text-sm text-ink-muted">{cat.description}</p>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button onClick={onStart} disabled={none}>Sync now</Button>
      </div>
    </Dialog>
  )
}

// What deleting synced data removes, asked before it happens.
function DeleteSynced({ open, onOpenChange, syncStatus, onConfirm }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Delete all synced data?" sheetOnPhone>
      <p className="text-base text-ink-muted">This removes everything synced from RSI:</p>
      <ul className="mt-2 list-disc space-y-1 pl-6 text-base text-ink-muted">
        <li>{`${syncStatus?.fleet_count ?? 0} fleet ships`}</li>
        <li>{`${syncStatus?.buyback_count ?? 0} buy-back pledges`}</li>
        <li>Your RSI profile</li>
        <li>Your consent to sync</li>
      </ul>
      <p className="mt-3 text-base text-ink-muted">It can’t be brought back, but you can sync again.</p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={() => onOpenChange(false)}>Keep it</Button>
        <Button onClick={onConfirm}>Delete all synced data</Button>
      </div>
    </Dialog>
  )
}

// /sync-import: when the hangar was last synced and how to sync again first
// (the plan's north star), then character backups, the HangarXplor import,
// the extension links and deleting synced data.
export default function Import() {
  const { data: appStatus, refetch: refetchStatus } = useStatus()
  const sync = useHangarSync()
  const { data: preferences, refetch: refetchPrefs } = usePreferences()
  const { data: syncStatus, loading, error, refetch: refetchSyncStatus } = useUserSyncStatus()
  const [choosing, setChoosing] = useState(false)
  const [categories, setCategories] = useState(defaultCategories)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [message, setMessage] = useState(null)
  const messageTimer = useRef(null)

  useEffect(() => () => clearTimeout(messageTimer.current), [])

  // A finished sync changes the last sync time and the counts; without this
  // they keep the numbers from when the page opened.
  useEffect(() => {
    if (sync.status === 'complete') {
      refetchSyncStatus()
      refetchStatus()
    }
  }, [sync.status, refetchSyncStatus, refetchStatus])

  const say = (text, where) => {
    clearTimeout(messageTimer.current)
    setMessage({ text, where })
    messageTimer.current = setTimeout(() => setMessage(null), 6000)
  }

  const openChoices = () => {
    setCategories(defaultCategories())
    setChoosing(true)
  }

  const startSync = async () => {
    setChoosing(false)
    try {
      if (!preferences?.sync_consent) {
        await setPreferences({ sync_consent: new Date().toISOString() })
        refetchPrefs()
      }
      sync.startSync(categories)
    } catch (err) {
      console.error('Sync did not start', err)
      say(`The sync didn’t start: ${err.message}`, 'sync')
    }
  }

  const removeSynced = async () => {
    setConfirmDelete(false)
    try {
      const result = await deleteSyncData()
      refetchSyncStatus()
      refetchPrefs()
      say(`Deleted ${result.fleet_deleted} ships and ${result.buyback_deleted} buy-back pledges${result.profile_deleted ? ', and your RSI profile' : ''}.`, 'delete')
    } catch (err) {
      console.error('Delete synced data failed', err)
      say(`Your synced data wasn’t deleted: ${err.message}`, 'delete')
    }
  }

  return (
    <div className="space-y-10">
      <PageHeader
        title="Sync and import"
        description="Bring your RSI hangar into SC Bridge with the SC Bridge Sync extension, and keep backups of your characters."
      />

      <Section title="Your hangar">
        {loading && <LoadingState shape="detail" label="Loading your last sync" />}
        {error && !loading && (
          <ErrorState title="Your last sync didn’t load" description="Check your connection, then try again." onRetry={refetchSyncStatus} />
        )}
        {syncStatus && !loading && (
          <SyncDataSection syncStatus={syncStatus} multiAccount={!!appStatus?.features?.multiAccount} />
        )}
        <SyncSection sync={sync} onSyncClick={openChoices} />
        {message?.where === 'sync' && <p role="alert" className="text-base text-ink">{message.text}</p>}
      </Section>

      <Section title="Character backups">
        <p className="max-w-prose text-base text-ink-muted">
          Back up your Star Citizen character files. The game keeps them as .chf files in this folder:
          <code data-code className="mt-1 block break-all font-mono text-ink">StarCitizen\LIVE\user\client\0\CustomCharacters\</code>
        </p>
        <CharacterBackup />
      </Section>

      <div className="space-y-3">
        <LegacyImport />
        {!['idle', 'detecting', 'no-extension'].includes(sync.status) && <ExtensionSection />}
      </div>

      {message?.where === 'delete' && <p role="status" className="text-base text-ink">{message.text}</p>}

      {syncStatus?.has_data && (
        <Section title="Delete your synced data">
          <p className="max-w-prose text-base text-ink-muted">
            Removes your fleet, buy-backs and RSI profile from SC Bridge. Your characters stay.
          </p>
          <Button variant="secondary" onClick={() => setConfirmDelete(true)}>Delete all synced data</Button>
        </Section>
      )}

      <SyncChoices
        open={choosing}
        onOpenChange={setChoosing}
        categories={categories}
        setCategories={setCategories}
        onStart={startSync}
      />
      <DeleteSynced open={confirmDelete} onOpenChange={setConfirmDelete} syncStatus={syncStatus} onConfirm={removeSynced} />
      <SyncMappingDialog
        mapping={sync.status === 'needs_mapping' ? sync.mapping : null}
        onResolve={sync.resolveMapping}
        onCancel={sync.cancelMapping}
      />
    </div>
  )
}
