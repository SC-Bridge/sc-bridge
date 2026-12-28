import { useState } from 'react'
import { useSyncStatus, triggerRSISync, triggerFullSync, triggerUexSync } from '../../hooks/useAPI'
import useTimezone from '../../hooks/useTimezone'
import Section from '../Settings/Section'
import Button from '../../ui/Button'
import DataTable from '../../ui/DataTable'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import { Message, ok, failed } from '../Account/accountParts'
import ConfirmAction from './ConfirmAction'
import { adminDate, syncSummary, syncStatusWord } from './adminFacts'

// Each run by hand writes as much as its scheduled run, and D1 bills writes,
// so each says what it costs before it runs.
const SYNCS = [
  { id: 'rsi', title: 'RSI images', run: triggerRSISync, label: 'Run the RSI sync', description: 'Ship pictures from RSI’s store.', cost: 'About 1,300 database writes.' },
  { id: 'uex', title: 'UEX prices', run: () => triggerUexSync('all'), label: 'Run the UEX sync', description: 'Commodity and item prices from UEX Corp. It also runs every two hours.', cost: 'About 5,500 database writes.' },
]

export default function AdminSync() {
  const { timezone } = useTimezone()
  const { data: history, loading, error, refetch } = useSyncStatus()
  const [running, setRunning] = useState(null)
  const [results, setResults] = useState({})
  const [asking, setAsking] = useState(false)
  const [fullResult, setFullResult] = useState(null)

  const run = async (sync) => {
    setRunning(sync.id)
    setResults((r) => ({ ...r, [sync.id]: null }))
    try {
      const data = await sync.run()
      setResults((r) => ({ ...r, [sync.id]: ok(`Finished: ${syncSummary(sync.id, data)}.`) }))
      setTimeout(refetch, 2000)
    } catch (err) {
      setResults((r) => ({ ...r, [sync.id]: failed(err, 'The sync failed.') }))
    } finally {
      setRunning(null)
    }
  }

  const runFull = async () => {
    setAsking(false)
    setRunning('all')
    setFullResult(null)
    try {
      await triggerFullSync()
      setFullResult(ok('The full sync has started.'))
      setTimeout(refetch, 5000)
    } catch (err) {
      setFullResult(failed(err, 'The full sync failed to start.'))
    } finally {
      setRunning(null)
    }
  }

  let historyBody
  if (loading) historyBody = <LoadingState label="Loading the sync history" />
  else if (error) historyBody = <ErrorState title="Unable to load the sync history" onRetry={refetch} />
  else if (!history?.length) historyBody = <EmptyState title="No syncs yet" description="Each sync, scheduled or by hand, is listed here." />
  else {
    historyBody = (
      <DataTable
        label="Recent syncs"
        columns={[
          { key: 'source', label: 'Sync' },
          { key: 'status', label: 'Result' },
          { key: 'records', label: 'Records', align: 'right' },
          { key: 'started', label: 'Started' },
          { key: 'error', label: 'Error' },
        ]}
        rows={history.map((s, i) => ({
          key: `${s.endpoint}-${s.started_at}-${i}`,
          source: s.source_label || s.endpoint,
          status: syncStatusWord(s.status),
          records: (s.record_count || 0).toLocaleString('en-US'),
          started: adminDate(s.started_at, timezone),
          error: s.error_message ? <span className="break-words">{s.error_message}</span> : null,
        }))}
        empty="None"
      />
    )
  }

  return (
    <div className="space-y-6">
      <Section id="admin-syncs" title="Run a sync" description="Each runs now, as its scheduled run would.">
        <ul className="grid gap-4 md:grid-cols-2">
          {SYNCS.map((s) => (
            <li key={s.id} className="space-y-3 rounded-xl border border-line p-4">
              <h3 className="text-base font-semibold text-ink">{s.title}</h3>
              <p className="text-base text-ink-muted">{s.description} {s.cost}</p>
              <Button variant="secondary" disabled={running !== null} onClick={() => run(s)}>
                {running === s.id ? 'Running…' : s.label}
              </Button>
              <Message result={results[s.id]} />
            </li>
          ))}
        </ul>
        <div className="space-y-3 rounded-xl border border-line p-4">
          <h3 className="text-base font-semibold text-ink">Full sync</h3>
          <p className="text-base text-ink-muted">RSI’s ship list and every ship picture. It runs a long time and calls RSI many times.</p>
          <Button variant="secondary" disabled={running !== null} onClick={() => setAsking(true)}>
            {running === 'all' ? 'Starting…' : 'Run the full sync'}
          </Button>
          <Message result={fullResult} />
        </div>
      </Section>

      <Section id="admin-sync-history" title="Recent syncs">
        {historyBody}
      </Section>

      <ConfirmAction open={asking} onOpenChange={setAsking} title="Run the full sync?" confirmLabel="Run the full sync" onConfirm={runFull}>
        <p>
          It reads RSI’s ship list and downloads every ship picture. It runs for a long time, calls RSI’s servers many
          times and uses Worker time.
        </p>
      </ConfirmAction>
    </div>
  )
}
