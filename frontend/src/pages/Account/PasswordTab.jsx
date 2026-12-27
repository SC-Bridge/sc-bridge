import { useState } from 'react'
import { authClient } from '../../lib/auth-client'
import Section from '../Settings/Section'
import Button from '../../ui/Button'
import TextField from '../../ui/TextField'
import LoadingState from '../../ui/LoadingState'
import { Message, ok, failed } from './accountParts'
import { authCall, setPassword } from './accountApi'
import { checkNewPassword, PASSWORD_HINT } from './securityFacts'
import { providerLabel } from './accountFacts'

// The Password tab: change the password, or set one when the player signs in
// only with Discord, Google, GitHub or Twitch. hasPassword is null while the
// sign-in methods load.
export default function PasswordTab({ hasPassword, providers = [], onPasswordSet }) {
  if (hasPassword === null) return <LoadingState label="Checking how you sign in" />
  return hasPassword === false
    ? <SetPassword providers={providers} onPasswordSet={onPasswordSet} />
    : <ChangePassword />
}

function ChangePassword() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const submit = async (e) => {
    e.preventDefault()
    const problem = checkNewPassword(next, confirm)
    if (problem) { setResult(failed(null, problem)); return }
    setBusy(true)
    setResult(null)
    try {
      await authCall(authClient.changePassword({ currentPassword: current, newPassword: next }), 'Your password wasn’t changed.')
      setCurrent('')
      setNext('')
      setConfirm('')
      setResult(ok('Your password is changed.'))
    } catch (err) {
      setResult(failed(err, 'Your password wasn’t changed.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section id="account-password" title="Change your password" description={PASSWORD_HINT}>
      <form onSubmit={submit} className="max-w-md space-y-4">
        <TextField label="Current password" type="password" value={current} onChange={setCurrent} required autoComplete="current-password" />
        <TextField label="New password" type="password" value={next} onChange={setNext} required minLength={8} autoComplete="new-password" />
        <TextField label="Confirm the new password" type="password" value={confirm} onChange={setConfirm} required autoComplete="new-password" />
        <Button type="submit" disabled={busy}>{busy ? 'Changing…' : 'Change password'}</Button>
        <Message result={result} />
      </form>
    </Section>
  )
}

function SetPassword({ providers, onPasswordSet }) {
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const others = providers.filter((p) => p !== 'credential').map(providerLabel).filter(Boolean)
  const via = others.length ? `You sign in with ${others.join(' and ')}. ` : ''

  const submit = async (e) => {
    e.preventDefault()
    const problem = checkNewPassword(next, confirm)
    if (problem) { setResult(failed(null, problem)); return }
    setBusy(true)
    setResult(null)
    try {
      await setPassword(next)
      setNext('')
      setConfirm('')
      setResult(ok('Your password is set.'))
      await onPasswordSet?.()
    } catch (err) {
      setResult(failed(err, 'Your password wasn’t set.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section
      id="account-password"
      title="Set a password"
      description={`${via}A password lets you sign in with your email too, and turn on two-factor sign-in.`}
    >
      <form onSubmit={submit} className="max-w-md space-y-4">
        <p className="text-base text-ink-muted">{PASSWORD_HINT}</p>
        <TextField label="New password" type="password" value={next} onChange={setNext} required minLength={8} autoComplete="new-password" />
        <TextField label="Confirm the password" type="password" value={confirm} onChange={setConfirm} required autoComplete="new-password" />
        <Button type="submit" disabled={busy}>{busy ? 'Setting…' : 'Set password'}</Button>
        <Message result={result} />
      </form>
    </Section>
  )
}
