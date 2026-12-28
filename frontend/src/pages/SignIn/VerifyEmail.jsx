import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { authClient } from '../../lib/auth-client'
import Button from '../../ui/Button'
import AuthLayout, { Notice, failed, lineLinkClass, ok } from './AuthLayout'
import { OFFLINE, authErrorText } from './authFacts'

// /verify-email after creating an account; Register passes the email as router
// state. Opened without it (a reload, a bookmark), the page can't resend.
export default function VerifyEmail() {
  const location = useLocation()
  const email = location.state?.email || ''
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null)

  const resend = async () => {
    setResult(null)
    setSending(true)
    try {
      const { error } = await authClient.sendVerificationEmail({ email })
      if (error) {
        console.error('Confirmation email was not sent', error)
        setResult(failed(authErrorText(error, 'The confirmation email wasn’t sent. Try again in a minute.')))
      } else {
        setResult(ok(`We sent a new confirmation link to ${email}.`))
      }
    } catch (err) {
      console.error('Confirmation email was not sent', err)
      setResult(failed(OFFLINE))
    } finally {
      setSending(false)
    }
  }

  return (
    <AuthLayout
      title="Check your email"
      description={email
        ? `We sent a confirmation link to ${email}. Open it to finish creating your account.`
        : 'We sent a confirmation link to your email address. Open it to finish creating your account.'}
      footer={<p><Link to="/login" className={lineLinkClass}>Back to sign in</Link></p>}
    >
      <p className="text-base text-ink-muted">Not there? Check your spam folder. The link signs you in when you open it.</p>
      {email && (
        <Button variant="secondary" onClick={resend} disabled={sending} className="w-full">
          {sending ? 'Sending…' : 'Send the link again'}
        </Button>
      )}
      <Notice result={result} />
    </AuthLayout>
  )
}
