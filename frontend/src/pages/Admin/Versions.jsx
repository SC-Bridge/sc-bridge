import { useState, useEffect, useCallback } from 'react'
import Section from '../Settings/Section'
import Button from '../../ui/Button'
import Select from '../../ui/Select'
import Tag from '../../ui/Tag'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import { Message, ok, failed } from '../Account/accountParts'
import ConfirmAction from './ConfirmAction'
import { adminRequest } from './adminApi'

function DefaultVersion() {
  const [versions, setVersions] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [target, setTarget] = useState(null)
  const [busy, setBusy] = useState(null)
  const [result, setResult] = useState(null)

  const load = useCallback(async () => {
    setLoadError(false)
    try {
      const data = await adminRequest('/api/patches')
      setVersions(Array.isArray(data) ? data : data.data || [])
    } catch {
      setLoadError(true)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const flip = async () => {
    const v = target
    setTarget(null)
    setBusy(v.code)
    setResult(null)
    try {
      const data = await adminRequest('/api/admin/versions/default', { method: 'PUT', body: { code: v.code } })
      const cleared = data.cache_purged ?? 0
      setResult(ok(`Players now see ${data.code} (${data.channel}). ${cleared.toLocaleString('en-US')} cached answer${cleared === 1 ? '' : 's'} cleared.`))
      await load()
    } catch (err) {
      setResult(failed(err, 'Unable to change the default version.'))
    } finally {
      setBusy(null)
    }
  }

  let body
  if (loadError) body = <ErrorState title="Unable to load the game versions" onRetry={load} />
  else if (!versions) body = <LoadingState label="Loading the game versions" />
  else if (versions.length === 0) body = <EmptyState title="No game versions yet" description="A data load adds the versions." />
  else {
    body = (
      <ul aria-label="Game versions" className="divide-y divide-line">
        {versions.map((v) => (
          <li key={v.code} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span data-code className="font-mono text-base text-ink">{v.code}</span>
                {v.channel && <Tag>{v.channel}</Tag>}
              </div>
              {v.build_number && <p className="text-sm text-ink-muted">Build <span data-code className="font-mono">{v.build_number}</span></p>}
            </div>
            {v.is_default === 1 ? (
              <Tag strong>Players see this</Tag>
            ) : (
              <Button variant="secondary" disabled={busy !== null} onClick={() => setTarget(v)}>
                {busy === v.code ? 'Changing…' : 'Set as default'}
                <span className="sr-only"> {v.code}</span>
              </Button>
            )}
          </li>
        ))}
      </ul>
    )
  }

  return (
    <Section
      id="admin-default-version"
      title="Default game version"
      description="The version every player sees unless they choose a preview. Changing it clears the cached answers, so every page reads the new version’s data at once. Preview data is not touched."
    >
      {body}
      <Message result={result} />
      <ConfirmAction
        open={!!target}
        onOpenChange={(open) => { if (!open) setTarget(null) }}
        title={target ? `Show players ${target.code}?` : ''}
        confirmLabel="Set as default"
        onConfirm={flip}
      >
        {target && (
          <p>
            Every player who hasn’t chosen a preview sees {target.code} ({target.channel || 'no channel'}) from now on, and every cached
            answer is cleared, so the first requests after this read the database.
          </p>
        )}
      </ConfirmAction>
    </Section>
  )
}

function PreviewData() {
  const [channel, setChannel] = useState('PTU')
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const purge = async () => {
    setAsking(false)
    setBusy(true)
    setResult(null)
    try {
      const data = await adminRequest('/api/admin/versions/ptu', { method: 'DELETE', body: { channel } })
      setResult(ok(`Cleared ${data.channel}’s data from ${data.tables_purged} tables.`))
    } catch (err) {
      setResult(failed(err, `Unable to clear ${channel}’s data.`))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section
      id="admin-preview-data"
      title="Preview channel data"
      description="Delete every table’s data for a preview channel. The channel stays listed, so players who chose it keep their choice when new data is loaded."
    >
      <div className="flex flex-wrap items-end gap-3">
        <Select
          label="Channel"
          value={channel}
          onChange={setChannel}
          options={[{ value: 'PTU', label: 'PTU' }, { value: 'EPTU', label: 'EPTU' }]}
        />
        <Button variant="secondary" disabled={busy} onClick={() => setAsking(true)}>
          {busy ? 'Clearing…' : `Clear ${channel} data`}
        </Button>
      </div>
      <Message result={result} />
      <ConfirmAction
        open={asking}
        onOpenChange={setAsking}
        title={`Clear ${channel} data?`}
        confirmLabel={`Clear ${channel} data`}
        onConfirm={purge}
      >
        <p>
          Every {channel} row is deleted from every game data table. Players on {channel} see nothing until its data is
          loaded again. This can’t be undone.
        </p>
      </ConfirmAction>
    </Section>
  )
}

export default function AdminVersions() {
  return (
    <div className="space-y-6">
      <DefaultVersion />
      <PreviewData />
    </div>
  )
}
