import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { signUp } from '../../lib/auth-client'
import Button from '../../ui/Button'
import TextField from '../../ui/TextField'
import Checkbox from '../../ui/Checkbox'
import AuthLayout, { Notice, failed, lineLinkClass, linkClass } from './AuthLayout'
import ProviderButtons from './ProviderButtons'
import { OFFLINE, PASSWORD_HINT, authErrorText, checkNewPassword, returnTo } from './authFacts'

// The terms and privacy pages open in a new tab, so the form keeps what was typed.
function PolicyLinks() {
  return (
    <>
      <a href="/terms" target="_blank" rel="noopener noreferrer" className={linkClass}>
        Terms of Service<span className="sr-only"> (opens in a new tab)</span>
      </a>
      {' and '}
      <a href="/privacy" target="_blank" rel="noopener noreferrer" className={linkClass}>
        Privacy Policy<span className="sr-only"> (opens in a new tab)</span>
      </a>
    </>
  )
}

export default function Register() {
  const navigate = useNavigate()
  const location = useLocation()
  const returnPath = returnTo(location.state)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const showError = (text) => setError(text ? failed(text) : null)

  const submit = async (e) => {
    e.preventDefault()
    setError(null)
    const problem = checkNewPassword(password, confirm)
    if (problem) {
      showError(problem)
      return
    }
    setBusy(true)
    try {
      // The confirmation link signs the player in and brings them back here.
      const result = await signUp.email({ name, email, password, callbackURL: returnPath })
      if (result.error) {
        console.error('Account was not created', result.error)
        showError(authErrorText(result.error, 'The account wasn’t created. Check the details and try again.'))
      } else {
        navigate('/verify-email', { replace: true, state: { email } })
      }
    } catch (err) {
      console.error('Account was not created', err)
      showError(OFFLINE)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title="Create an account"
      description="Keep your hangar, fleet and builds in one place."
      footer={(
        <p>Already have an account? <Link to="/login" state={location.state} className={lineLinkClass}>Sign in</Link></p>
      )}
    >
      <Notice result={error} />

      <form onSubmit={submit} className="space-y-4">
        <TextField label="Display name" value={name} onChange={setName} required autoComplete="name" />
        <TextField label="Email" type="email" value={email} onChange={setEmail} required autoComplete="email" />
        <div className="space-y-1">
          <TextField label="Password" type="password" value={password} onChange={setPassword} required minLength={8} autoComplete="new-password" aria-describedby="password-hint" />
          <p id="password-hint" className="text-sm text-ink-muted">{PASSWORD_HINT}</p>
        </div>
        <TextField label="Type the password again" type="password" value={confirm} onChange={setConfirm} required autoComplete="new-password" />
        <Checkbox
          checked={agreed}
          onChange={setAgreed}
          label={<span className="text-base">I agree to the <PolicyLinks /></span>}
        />
        <Button type="submit" disabled={busy || !agreed} className="w-full">{busy ? 'Creating your account…' : 'Create account'}</Button>
      </form>

      <section aria-labelledby="other-ways" className="space-y-3 border-t border-line pt-6">
        <h2 id="other-ways" className="text-base font-semibold text-ink">Or sign up with</h2>
        <ProviderButtons returnTo={returnPath} busy={busy} setBusy={setBusy} onError={showError} verb="Sign up" />
        <p className="text-sm text-ink-muted">Signing up with one of these means you agree to the <PolicyLinks />.</p>
      </section>
    </AuthLayout>
  )
}
