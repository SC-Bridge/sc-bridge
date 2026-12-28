import { useState, useEffect, useCallback } from 'react'
import useTimezone from '../../hooks/useTimezone'
import Section from '../Settings/Section'
import Button from '../../ui/Button'
import TextField from '../../ui/TextField'
import DataTable from '../../ui/DataTable'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import { Message, ok, failed } from '../Account/accountParts'
import ConfirmAction from './ConfirmAction'
import Accounts from './Accounts'
import { adminRequest } from './adminApi'
import { adminDate } from './adminFacts'

function Invites() {
  const { timezone } = useTimezone()
  const [invites, setInvites] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [newUrl, setNewUrl] = useState(null)
  const [result, setResult] = useState(null)

  const load = useCallback(async () => {
    setLoadError(false)
    try {
      const data = await adminRequest('/api/admin/invites')
      setInvites(Array.isArray(data) ? data : [])
    } catch {
      setLoadError(true)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const make = async () => {
    setAsking(false)
    setBusy(true)
    setNewUrl(null)
    setResult(null)
    try {
      const data = await adminRequest('/api/admin/invites', { method: 'POST' })
      setNewUrl(data.url)
      setInvites((prev) => [{ token: data.token, created_at: new Date().toISOString(), used_at: null }, ...(prev || [])])
    } catch (err) {
      setResult(failed(err, 'The invite link wasn’t made.'))
    } finally {
      setBusy(false)
    }
  }

  const copy = () => {
    navigator.clipboard.writeText(newUrl).then(
      () => setResult(ok('Copied the link.')),
      () => setResult(failed(null, 'The link wasn’t copied. Select it and copy it yourself.')),
    )
  }

  let list
  if (loadError) list = <ErrorState title="Unable to load the invite links" onRetry={load} />
  else if (!invites) list = <LoadingState label="Loading the invite links" />
  else {
    list = (
      <DataTable
        label="Invite links"
        columns={[{ key: 'token', label: 'Invite' }, { key: 'made', label: 'Made' }, { key: 'status', label: 'Status' }]}
        rows={invites.map((inv) => ({
          key: inv.token,
          token: <span data-code className="font-mono">{inv.token.slice(0, 8)}</span>,
          made: adminDate(inv.created_at, timezone),
          status: inv.used_at ? 'Used' : 'Not used yet',
        }))}
        empty="Not known"
      />
    )
  }

  return (
    <Section id="admin-invites" title="Invite links" description="Each link signs up one new account. Share it only with someone you trust.">
      <Button variant="secondary" disabled={busy} onClick={() => setAsking(true)}>{busy ? 'Making…' : 'Make an invite link'}</Button>
      {newUrl && (
        <div className="flex flex-wrap items-end gap-3">
          <TextField label="New invite link" value={newUrl} onChange={() => {}} readOnly onFocus={(e) => e.target.select()} className="min-w-0 flex-1" />
          <Button variant="secondary" onClick={copy}>Copy the link</Button>
        </div>
      )}
      <Message result={result} />
      {list}
      <ConfirmAction open={asking} onOpenChange={setAsking} title="Make an invite link?" confirmLabel="Make the link" onConfirm={make}>
        <p>The link signs up the next person who opens it as a new SC Bridge account. It works once.</p>
      </ConfirmAction>
    </Section>
  )
}

// The Users tab (UX overhaul plan 57): every account, then invite links. It
// also answers /users.
export default function AdminUsers() {
  return (
    <div className="space-y-6">
      <Accounts />
      <Invites />
    </div>
  )
}
