import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { authClient } from '../../lib/auth-client'
import Button from '../../ui/Button'
import TextField from '../../ui/TextField'
import LinkButton from '../../ui/LinkButton'
import AuthLayout, { Notice, failed, lineLinkClass, ok } from './AuthLayout'
import { OFFLINE, PASSWORD_HINT, authErrorText, checkNewPassword } from './authFacts'

const EXPIRED = 'This reset link has run out or was used already. Ask for a new one.'

// /reset-password?token=… from the reset email. Better Auth sends
// ?error=INVALID_TOKEN instead when the link has run out.
export default function ResetPassword() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const token = params.get('token')
  const linkError = params.get('error')

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(linkError === 'INVALID_TOKEN' ? failed(EXPIRED) : null)

  const done = result?.kind === 'ok'
  useEffect(() => {
    if (!done) return undefined
    const timer = setTimeout(() => navigate('/login', { replace: true }), 3000)
    return () => clearTimeout(timer)
  }, [done, navigate])

  const submit = async (e) => {
    e.preventDefault()
    setResult(null)
    const problem = checkNewPassword(password, confirm)
    if (problem) {
      setResult(failed(problem))
      return
    }
    setBusy(true)
    try {
      const { error } = await authClient.resetPassword({ newPassword: password, token })
      if (error) {
        console.error('Password was not reset', error)
        setResult(failed(authErrorText(error, 'The password wasn’t changed. Try again, or ask for a new reset link.')))
      } else {
        setResult(ok('Your password is changed. Taking you to sign in…'))
      }
    } catch (err) {
      console.error('Password was not reset', err)
      setResult(failed(OFFLINE))
    } finally {
      setBusy(false)
    }
  }

  const back = <p><Link to="/login" className={lineLinkClass}>Back to sign in</Link></p>

  if (done) {
    return (
      <AuthLayout title="Password changed" footer={<p><Link to="/login" className={lineLinkClass}>Sign in now</Link></p>}>
        <Notice result={result} />
      </AuthLayout>
    )
  }

  if (!token) {
    return (
      <AuthLayout title="Reset your password" footer={back}>
        <Notice result={result || failed('This page needs the link from your reset email. Ask for a new one.')} />
        <LinkButton to="/forgot-password" variant="primary" className="w-full">Ask for a new reset link</LinkButton>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Choose a new password" footer={back}>
      <Notice result={result} />
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1">
          <TextField label="New password" type="password" value={password} onChange={setPassword} required minLength={8} autoComplete="new-password" autoFocus aria-describedby="password-hint" />
          <p id="password-hint" className="text-sm text-ink-muted">{PASSWORD_HINT}</p>
        </div>
        <TextField label="Type it again" type="password" value={confirm} onChange={setConfirm} required minLength={8} autoComplete="new-password" />
        <Button type="submit" disabled={busy} className="w-full">{busy ? 'Saving…' : 'Save the new password'}</Button>
      </form>
    </AuthLayout>
  )
}
