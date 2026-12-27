import { useState, useEffect, useCallback } from 'react'
import { authClient } from '../../lib/auth-client'
import Section from '../Settings/Section'
import Button from '../../ui/Button'
import Dialog from '../../ui/Dialog'
import TextField from '../../ui/TextField'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { Message, ok, failed } from './accountParts'
import { authCall } from './accountApi'
import { formatWhen } from './accountFacts'
import { passkeyName } from './securityFacts'

// The Passkeys tab: sign in with a fingerprint, face or security key. Add,
// rename and remove passkeys; removing asks first.
export default function PasskeysTab({ zone }) {
  const [list, setList] = useState({ data: null, error: null })
  const [result, setResult] = useState(null)
  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [editing, setEditing] = useState(null) // { id, name }
  const [removing, setRemoving] = useState(null) // passkey
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setList((l) => ({ ...l, error: null }))
    try {
      const data = await authCall(authClient.passkey.listUserPasskeys(), 'Your passkeys didn’t load.')
      setList({ data: data || [], error: null })
    } catch (err) {
      setList({ data: null, error: err })
    }
  }, [])
  useEffect(() => { load() }, [load])

  const add = async (e) => {
    e.preventDefault()
    setBusy(true)
    setResult(null)
    try {
      const name = newName.trim()
      await authCall(authClient.passkey.addPasskey(name ? { name } : {}), 'The passkey wasn’t added.')
      setAdding(false)
      setNewName('')
      setResult(ok('Your passkey is added.'))
      await load()
    } catch (err) {
      setResult(failed(err, 'The passkey wasn’t added.'))
    } finally {
      setBusy(false)
    }
  }

  const rename = async (e) => {
    e.preventDefault()
    setBusy(true)
    setResult(null)
    try {
      await authCall(authClient.passkey.updatePasskey({ id: editing.id, name: editing.name.trim() }), 'The passkey wasn’t renamed.')
      setEditing(null)
      setResult(ok('The passkey is renamed.'))
      await load()
    } catch (err) {
      setResult(failed(err, 'The passkey wasn’t renamed.'))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    const target = removing
    setBusy(true)
    setResult(null)
    try {
      await authCall(authClient.passkey.deletePasskey({ id: target.id }), 'The passkey wasn’t removed.')
      setRemoving(null)
      setResult(ok(`${passkeyName(target)} is removed.`))
      await load()
    } catch (err) {
      setRemoving(null)
      setResult(failed(err, 'The passkey wasn’t removed.'))
    } finally {
      setBusy(false)
    }
  }

  let content
  if (list.error) {
    content = <ErrorState title="Your passkeys didn’t load" description={list.error.message} onRetry={load} />
  } else if (!list.data) {
    content = <LoadingState label="Loading your passkeys" />
  } else {
    content = (
      <div className="space-y-4">
        {list.data.length === 0
          ? <p className="text-base text-ink">You haven’t added a passkey yet.</p>
          : (
            <ul aria-label="Your passkeys" className="space-y-3">
              {list.data.map((pk) => {
                const added = formatWhen(pk.createdAt, zone)
                return (
                  <li key={pk.id} className="rounded-xl border border-line bg-surface-raised p-4">
                    {editing?.id === pk.id ? (
                      <form onSubmit={rename} className="max-w-md space-y-3">
                        <TextField label="Passkey name" value={editing.name} onChange={(name) => setEditing({ ...editing, name })} autoComplete="off" />
                        <div className="flex flex-wrap gap-2">
                          <Button type="submit" disabled={busy || !editing.name.trim()}>Save</Button>
                          <Button variant="quiet" onClick={() => setEditing(null)}>Cancel</Button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="break-words text-base font-medium text-ink">{passkeyName(pk)}</p>
                          {added && <p className="text-base text-ink-muted">Added {added}</p>}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button variant="secondary" onClick={() => setEditing({ id: pk.id, name: pk.name || '' })}>Rename</Button>
                          <Button variant="secondary" onClick={() => setRemoving(pk)}>Remove</Button>
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        {adding ? (
          <form onSubmit={add} className="max-w-md space-y-3">
            <TextField label="Name (optional)" value={newName} onChange={setNewName} placeholder="For example, laptop or YubiKey" autoComplete="off" />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>{busy ? 'Waiting for your device…' : 'Continue'}</Button>
              <Button variant="quiet" onClick={() => { setAdding(false); setNewName('') }}>Cancel</Button>
            </div>
          </form>
        ) : (
          <Button onClick={() => { setResult(null); setAdding(true) }}>Add a passkey</Button>
        )}
      </div>
    )
  }

  return (
    <Section
      id="account-passkeys"
      title="Passkeys"
      description="Sign in with your fingerprint, your face or a security key instead of a password."
    >
      {content}
      <Message result={result} />
      <Dialog
        open={!!removing}
        onOpenChange={(open) => { if (!open) setRemoving(null) }}
        title="Remove this passkey?"
        sheetOnPhone
      >
        {removing && (
          <div className="space-y-4">
            <p className="text-base text-ink">You won’t be able to sign in with {passkeyName(removing)} any more. You can add it again later.</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setRemoving(null)}>Keep it</Button>
              <Button onClick={remove} disabled={busy}>{busy ? 'Removing…' : 'Remove passkey'}</Button>
            </div>
          </div>
        )}
      </Dialog>
    </Section>
  )
}
