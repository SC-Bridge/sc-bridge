import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { authClient, signIn } from '../../lib/auth-client'
import Button from '../../ui/Button'
import TextField from '../../ui/TextField'
import Disclosure from '../../ui/Disclosure'
import AuthLayout, { Notice, failed, lineLinkClass, ok } from './AuthLayout'
import ProviderButtons from './ProviderButtons'
import { OFFLINE, authErrorText, rememberReturn, returnTo } from './authFacts'

// Email me a sign-in link (Better Auth magic link). It brings the player back
// to the page they came from (Gavin's call; it went home before).
function EmailLink({ returnPath }) {
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null)

  const send = async (e) => {
    e.preventDefault()
    setResult(null)
    setSending(true)
    try {
      const { error } = await authClient.signIn.magicLink({ email, callbackURL: returnPath })
      if (error) {
        console.error('Sign-in link was not sent', error)
        setResult(failed(authErrorText(error, 'The sign-in link wasn’t sent. Check the email address and try again.')))
      } else {
        setResult(ok(`We sent a sign-in link to ${email}. It works for 10 minutes.`))
      }
    } catch (err) {
      console.error('Sign-in link was not sent', err)
      setResult(failed(OFFLINE))
    } finally {
      setSending(false)
    }
  }

  if (result?.kind === 'ok') return <Notice result={result} />
  return (
    <form onSubmit={send} className="space-y-4">
      <p className="text-base text-ink-muted">No password needed: we email you a link that signs you in.</p>
      <Notice result={result} />
      <TextField label="Email" type="email" value={email} onChange={setEmail} required autoComplete="email" />
      <Button type="submit" variant="secondary" disabled={sending} className="w-full">
        {sending ? 'Sending…' : 'Email me a link'}
      </Button>
    </form>
  )
}

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const returnPath = returnTo(location.state)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [unverified, setUnverified] = useState(false)
  const [resend, setResend] = useState(null)

  const showError = (text) => setError(text ? failed(text) : null)

  const submit = async (e) => {
    e.preventDefault()
    setError(null)
    setUnverified(false)
    setResend(null)
    setBusy(true)
    // A player with two-factor on is sent to /2fa by a full page load.
    rememberReturn(returnPath)
    try {
      const result = await signIn.email({ email, password })
      if (result.error) {
        console.error('Sign-in failed', result.error)
        setUnverified(result.error.code === 'EMAIL_NOT_VERIFIED')
        showError(authErrorText(result.error, 'Sign-in didn’t work. Check your email and password and try again.'))
      } else if (!result.data?.twoFactorRedirect) {
        navigate(returnPath, { replace: true })
      }
    } catch (err) {
      console.error('Sign-in failed', err)
      showError(OFFLINE)
    } finally {
      setBusy(false)
    }
  }

  const resendLink = async () => {
    setResend(null)
    try {
      const { error: sendError } = await authClient.sendVerificationEmail({ email })
      if (sendError) {
        console.error('Confirmation email was not sent', sendError)
        setResend(failed(authErrorText(sendError, 'The confirmation email wasn’t sent. Try again in a minute.')))
      } else {
        setResend(ok(`We sent a new confirmation link to ${email}.`))
      }
    } catch (err) {
      console.error('Confirmation email was not sent', err)
      setResend(failed(OFFLINE))
    }
  }

  const passkey = async () => {
    setError(null)
    setBusy(true)
    try {
      const result = await authClient.signIn.passkey()
      if (result?.error) {
        console.error('Passkey sign-in failed', result.error)
        showError(authErrorText(result.error, 'Passkey sign-in didn’t work. Try again, or use another way to sign in.'))
      } else {
        navigate(returnPath, { replace: true })
      }
    } catch (err) {
      console.error('Passkey sign-in failed', err)
      showError(OFFLINE)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title="Sign in"
      description="Sign in to see your hangar, fleet and saved builds."
      footer={(
        <p>New to SC Bridge? <Link to="/register" state={location.state} className={lineLinkClass}>Create an account</Link></p>
      )}
    >
      <Notice result={error} />
      {unverified && (
        <div className="space-y-3">
          <Button variant="secondary" onClick={resendLink} className="w-full">Send the confirmation link again</Button>
          <Notice result={resend} />
        </div>
      )}

      <form onSubmit={submit} className="space-y-4">
        <TextField label="Email" type="email" value={email} onChange={setEmail} required autoComplete="email" />
        <TextField label="Password" type="password" value={password} onChange={setPassword} required autoComplete="current-password" />
        <Button type="submit" disabled={busy} className="w-full">{busy ? 'Signing in…' : 'Sign in'}</Button>
        <p className="text-base">
          <Link to="/forgot-password" className={lineLinkClass}>Forgot your password?</Link>
        </p>
      </form>

      <section aria-labelledby="other-ways" className="space-y-3 border-t border-line pt-6">
        <h2 id="other-ways" className="text-base font-semibold text-ink">Other ways to sign in</h2>
        <ProviderButtons returnTo={returnPath} busy={busy} setBusy={setBusy} onError={showError} />
        <Button variant="secondary" disabled={busy} onClick={passkey} className="w-full">Sign in with a passkey</Button>
        <Disclosure summary="Email me a sign-in link">
          <EmailLink returnPath={returnPath} />
        </Disclosure>
      </section>
    </AuthLayout>
  )
}
