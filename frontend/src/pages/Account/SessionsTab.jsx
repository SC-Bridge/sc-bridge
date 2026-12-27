import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { authClient, signOut } from '../../lib/auth-client'
import Section from '../Settings/Section'
import Button from '../../ui/Button'
import Dialog from '../../ui/Dialog'
import Tag from '../../ui/Tag'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { Message, failed, ok } from './accountParts'
import { authCall } from './accountApi'
import { formatWhen } from './accountFacts'
import { deviceLabel, liveSessions } from './securityFacts'

// The Sessions tab: every device signed in to the account. Signing out
// another device is one click; signing out this device, or every device,
// asks first and then goes to the sign-in page.
export default function SessionsTab({ zone, currentToken }) {
  const navigate = useNavigate()
  const [list, setList] = useState({ data: null, error: null })
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(null) // token being signed out, or 'all'
  const [confirm, setConfirm] = useState(null) // 'this' | 'all'

  const load = useCallback(async () => {
    setList((l) => ({ ...l, error: null }))
    try {
      const data = await authCall(authClient.listSessions(), 'Your sessions didn’t load.')
      setList({ data: data || [], error: null })
    } catch (err) {
      setList({ data: null, error: err })
    }
  }, [])
  useEffect(() => { load() }, [load])

  const leave = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  const signOutDevice = async (row) => {
    setBusy(row.token)
    setResult(null)
    try {
      await authCall(authClient.revokeSession({ token: row.token }), 'That device wasn’t signed out.')
      if (row.isCurrent) { await leave(); return }
      setResult(ok(`${deviceLabel(row.userAgent) || 'That device'} is signed out.`))
      await load()
    } catch (err) {
      setConfirm(null)
      setResult(failed(err, 'That device wasn’t signed out.'))
    } finally {
      setBusy(null)
    }
  }

  const signOutAll = async () => {
    setBusy('all')
    setResult(null)
    try {
      await authCall(authClient.revokeSessions(), 'Your devices weren’t signed out.')
      await leave()
    } catch (err) {
      setConfirm(null)
      setResult(failed(err, 'Your devices weren’t signed out.'))
    } finally {
      setBusy(null)
    }
  }

  const rows = list.data ? liveSessions(list.data, currentToken) : []
  const current = rows.find((r) => r.isCurrent)

  let content
  if (list.error) {
    content = <ErrorState title="Your sessions didn’t load" description={list.error.message} onRetry={load} />
  } else if (!list.data) {
    content = <LoadingState label="Loading your sessions" />
  } else if (rows.length === 0) {
    content = <p className="text-base text-ink">No devices are signed in.</p>
  } else {
    content = (
      <div className="space-y-4">
        <ul aria-label="Signed-in devices" className="space-y-3">
          {rows.map((row) => {
            const ends = formatWhen(row.expiresAt, zone)
            return (
              <li key={row.id || row.token} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-raised p-4">
                <div className="min-w-0 space-y-1">
                  <p className="flex flex-wrap items-center gap-2 text-base font-medium text-ink">
                    {deviceLabel(row.userAgent) || 'Unknown device'}
                    {row.isCurrent && <Tag strong>This device</Tag>}
                  </p>
                  {ends && <p className="text-base text-ink-muted">Signed in until {ends}</p>}
                </div>
                <Button
                  variant="secondary"
                  disabled={!!busy}
                  onClick={() => (row.isCurrent ? setConfirm('this') : signOutDevice(row))}
                >
                  {busy === row.token ? 'Signing out…' : 'Sign out'}
                </Button>
              </li>
            )
          })}
        </ul>
        {rows.length > 1 && (
          <Button variant="secondary" disabled={!!busy} onClick={() => setConfirm('all')}>Sign out everywhere</Button>
        )}
      </div>
    )
  }

  return (
    <Section
      id="account-sessions"
      title="Signed-in devices"
      description="Sign out of a device you no longer use, or one you don’t recognise."
    >
      {content}
      <Message result={result} />
      <Dialog
        open={!!confirm}
        onOpenChange={(open) => { if (!open) setConfirm(null) }}
        title={confirm === 'all' ? 'Sign out of every device?' : 'Sign out of this device?'}
        sheetOnPhone
      >
        <div className="space-y-4">
          <p className="text-base text-ink">
            {confirm === 'all'
              ? `This signs you out of ${rows.length} devices, this one included. You’ll go to the sign-in page.`
              : 'You’ll go to the sign-in page.'}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirm(null)}>Stay signed in</Button>
            <Button
              disabled={!!busy}
              onClick={() => (confirm === 'all' ? signOutAll() : current && signOutDevice(current))}
            >
              {busy ? 'Signing out…' : (confirm === 'all' ? 'Sign out everywhere' : 'Sign out')}
            </Button>
          </div>
        </div>
      </Dialog>
    </Section>
  )
}
