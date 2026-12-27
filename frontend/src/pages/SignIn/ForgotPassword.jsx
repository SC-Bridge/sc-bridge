import { useState } from 'react'
import { Link } from 'react-router-dom'
import { authClient } from '../../lib/auth-client'
import Button from '../../ui/Button'
import TextField from '../../ui/TextField'
import AuthLayout, { Notice, failed, lineLinkClass, ok } from './AuthLayout'
import { OFFLINE, authErrorText } from './authFacts'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const submit = async (e) => {
    e.preventDefault()
    setResult(null)
    setBusy(true)
    try {
      const { error } = await authClient.requestPasswordReset({ email, redirectTo: '/reset-password' })
      if (error) {
        console.error('Reset email was not sent', error)
        setResult(failed(authErrorText(error, 'The reset email wasn’t sent. Check the email address and try again.')))
      } else {
        setResult(ok(`If an account uses ${email}, we sent it a link to reset the password. It works for 10 minutes.`))
      }
    } catch (err) {
      console.error('Reset email was not sent', err)
      setResult(failed(OFFLINE))
    } finally {
      setBusy(false)
    }
  }

  const footer = <p><Link to="/login" className={lineLinkClass}>Back to sign in</Link></p>

  if (result?.kind === 'ok') {
    return (
      <AuthLayout title="Check your email" footer={footer}>
        <Notice result={result} />
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Reset your password"
      description="Type your email and we’ll send you a link to choose a new password."
      footer={footer}
    >
      <Notice result={result} />
      <form onSubmit={submit} className="space-y-4">
        <TextField label="Email" type="email" value={email} onChange={setEmail} required autoComplete="email" autoFocus />
        <Button type="submit" disabled={busy} className="w-full">{busy ? 'Sending…' : 'Send the reset link'}</Button>
      </form>
    </AuthLayout>
  )
}
