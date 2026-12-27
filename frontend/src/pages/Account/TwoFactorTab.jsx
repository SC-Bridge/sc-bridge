import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { authClient } from '../../lib/auth-client'
import Section from '../Settings/Section'
import Button from '../../ui/Button'
import TextField from '../../ui/TextField'
import { Message, ok, failed } from './accountParts'
import { authCall } from './accountApi'
import { totpSecret, cleanCode } from './securityFacts'

// The Two-factor tab: turn an authenticator-app code on or off. Both need the
// password; a player without one is sent to the Password tab. onChanged
// refreshes the session so the header and sign-in know.
export default function TwoFactorTab({ user, hasPassword, onChanged, onOpenTab }) {
  const [enabled, setEnabled] = useState(!!user.twoFactorEnabled)
  const [step, setStep] = useState('idle') // idle | password | scan
  const [password, setPassword] = useState('')
  const [setup, setSetup] = useState(null) // { uri, backupCodes }
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const cancel = () => {
    setStep('idle')
    setPassword('')
    setSetup(null)
    setCode('')
    setResult(null)
  }

  const start = async (e) => {
    e.preventDefault()
    setBusy(true)
    setResult(null)
    try {
      const data = await authCall(authClient.twoFactor.enable({ password }), 'Two-factor sign-in wasn’t started.')
      if (!data?.totpURI) throw new Error('Two-factor sign-in wasn’t started.')
      setSetup({ uri: data.totpURI, backupCodes: data.backupCodes || [] })
      setPassword('')
      setStep('scan')
    } catch (err) {
      setResult(failed(err, 'Two-factor sign-in wasn’t started.'))
    } finally {
      setBusy(false)
    }
  }

  const verify = async (e) => {
    e.preventDefault()
    setBusy(true)
    setResult(null)
    try {
      await authCall(authClient.twoFactor.verifyTotp({ code }), 'That code didn’t work. Check the app and try again.')
      setEnabled(true)
      setStep('idle')
      setSetup(null)
      setCode('')
      setResult(ok('Two-factor sign-in is on.'))
      await onChanged?.()
    } catch (err) {
      setResult(failed(err, 'That code didn’t work. Check the app and try again.'))
    } finally {
      setBusy(false)
    }
  }

  const turnOff = async (e) => {
    e.preventDefault()
    setBusy(true)
    setResult(null)
    try {
      await authCall(authClient.twoFactor.disable({ password }), 'Two-factor sign-in wasn’t turned off.')
      setEnabled(false)
      setStep('idle')
      setPassword('')
      setResult(ok('Two-factor sign-in is off.'))
      await onChanged?.()
    } catch (err) {
      setResult(failed(err, 'Two-factor sign-in wasn’t turned off.'))
    } finally {
      setBusy(false)
    }
  }

  const askPassword = (onSubmit, action, busyText) => (
    <form onSubmit={onSubmit} className="max-w-md space-y-3">
      <TextField label="Your password" type="password" value={password} onChange={setPassword} required autoComplete="current-password" />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || !password}>{busy ? busyText : action}</Button>
        <Button variant="quiet" onClick={cancel}>Cancel</Button>
      </div>
    </form>
  )

  let body
  if (step === 'scan' && setup) {
    body = <SetupSteps setup={setup} code={code} setCode={setCode} busy={busy} onVerify={verify} onCancel={cancel} setResult={setResult} />
  } else if (enabled) {
    body = (
      <div className="space-y-3">
        <p className="text-base text-ink">Two-factor sign-in is on. You enter a code from your authenticator app when you sign in.</p>
        {step === 'password'
          ? askPassword(turnOff, 'Turn it off', 'Turning off…')
          : <Button variant="secondary" onClick={() => { setResult(null); setStep('password') }}>Turn off two-factor</Button>}
      </div>
    )
  } else if (hasPassword === false) {
    body = (
      <div className="space-y-3">
        <p className="text-base text-ink">Two-factor sign-in needs a password. Set one on the Password tab first.</p>
        <Button variant="secondary" onClick={() => onOpenTab?.('password')}>Go to the Password tab</Button>
      </div>
    )
  } else {
    body = (
      <div className="space-y-3">
        <p className="text-base text-ink">Two-factor sign-in is off, so your password alone signs you in.</p>
        {step === 'password'
          ? askPassword(start, 'Continue', 'Setting up…')
          : <Button onClick={() => { setResult(null); setStep('password') }}>Turn on two-factor</Button>}
      </div>
    )
  }

  return (
    <Section
      id="account-two-factor"
      title="Two-factor sign-in"
      description="A code from an authenticator app, as well as your password, each time you sign in."
    >
      {body}
      <Message result={result} />
    </Section>
  )
}

function SetupSteps({ setup, code, setCode, busy, onVerify, onCancel, setResult }) {
  const secret = totpSecret(setup.uri)
  const [copied, setCopied] = useState(null)

  const copy = async (what, text) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(what)
      setTimeout(() => setCopied(null), 2000)
    } catch {
      setResult(failed(null, 'That couldn’t be copied. Select it and copy it by hand.'))
    }
  }

  return (
    <form onSubmit={onVerify} className="space-y-4">
      <ol className="max-w-prose list-decimal space-y-5 pl-6 text-base text-ink">
        <li className="space-y-3">
          <span>Scan this code with your authenticator app.</span>
          <div className="w-fit rounded-lg border border-line bg-white p-3">
            <QRCodeSVG value={setup.uri} size={192} title="Code to scan with your authenticator app" />
          </div>
          {secret && (
            <div className="space-y-2">
              <p className="text-ink-muted">Or type this key into the app.</p>
              <div className="flex flex-wrap items-center gap-2">
                <code data-code className="break-all rounded-lg border border-line bg-surface-raised px-3 py-2 font-mono text-base text-ink select-all">{secret}</code>
                <Button variant="secondary" onClick={() => copy('key', secret)}>{copied === 'key' ? 'Copied' : 'Copy the key'}</Button>
              </div>
            </div>
          )}
        </li>
        {setup.backupCodes.length > 0 && (
          <li className="space-y-3">
            <span>Save these backup codes somewhere safe. Each one signs you in once if you lose your app.</span>
            <ul aria-label="Backup codes" className="grid w-fit grid-cols-2 gap-x-6 gap-y-1 rounded-lg border border-line bg-surface-raised px-4 py-3">
              {setup.backupCodes.map((c) => <li key={c} data-code className="font-mono text-base text-ink">{c}</li>)}
            </ul>
            <Button variant="secondary" onClick={() => copy('codes', setup.backupCodes.join('\n'))}>{copied === 'codes' ? 'Copied' : 'Copy the codes'}</Button>
          </li>
        )}
        <li className="space-y-3">
          <span>Enter the 6-digit code the app shows.</span>
          <TextField
            label="Code from your app"
            className="max-w-xs"
            value={code}
            onChange={(v) => setCode(cleanCode(v))}
            inputMode="numeric"
            autoComplete="one-time-code"
            required
          />
        </li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Turn on'}</Button>
        <Button variant="quiet" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}
