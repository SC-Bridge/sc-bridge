import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { authClient } from '../../lib/auth-client'
import Button from '../../ui/Button'
import TextField from '../../ui/TextField'
import AuthLayout, { Notice, failed, lineLinkClass } from './AuthLayout'
import { OFFLINE, authErrorText, takeReturn } from './authFacts'
import { cleanCode } from '../Account/securityFacts'

// /2fa: the second step for a player with two-factor on. Better Auth's client
// sends the browser here after the password; the address they came from waits
// in sessionStorage (Gavin's call: back to it, not home).
export default function TwoFactorVerify() {
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [backup, setBackup] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const submit = async (e) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const result = backup
        ? await authClient.twoFactor.verifyBackupCode({ code: code.trim() })
        : await authClient.twoFactor.verifyTotp({ code })
      if (result.error) {
        console.error('Two-factor check failed', result.error)
        setError(failed(authErrorText(result.error, backup
          ? 'That backup code didn’t work. Check it and try again.'
          : 'That code didn’t work. Type the code your authenticator app shows now.')))
      } else {
        navigate(takeReturn(), { replace: true })
      }
    } catch (err) {
      console.error('Two-factor check failed', err)
      setError(failed(OFFLINE))
    } finally {
      setBusy(false)
    }
  }

  const switchMode = () => {
    setBackup((b) => !b)
    setCode('')
    setError(null)
  }

  return (
    <AuthLayout
      title={backup ? 'Use a backup code' : 'Two-factor sign-in'}
      description={backup
        ? 'Type one of the backup codes you saved when you turned on two-factor. Each code works once.'
        : 'Type the 6-digit code from your authenticator app.'}
      footer={<p><Link to="/login" className={lineLinkClass}>Start over</Link></p>}
    >
      <Notice result={error} />
      <form onSubmit={submit} className="space-y-4">
        {backup ? (
          <TextField key="backup" label="Backup code" value={code} onChange={setCode} required autoFocus autoComplete="one-time-code" maxLength={20} />
        ) : (
          <TextField key="totp" label="6-digit code" value={code} onChange={(v) => setCode(cleanCode(v))} required autoFocus autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} />
        )}
        <Button type="submit" disabled={busy} className="w-full">{busy ? 'Checking…' : 'Sign in'}</Button>
      </form>
      <Button variant="quiet" onClick={switchMode} className="w-full">
        {backup ? 'Use your authenticator app instead' : 'Use a backup code instead'}
      </Button>
    </AuthLayout>
  )
}
