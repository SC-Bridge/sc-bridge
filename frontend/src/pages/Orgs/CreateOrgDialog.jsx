import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { generateOrgVerification, checkOrgVerification, useOrgVerificationStatus } from '../../hooks/useAPI'
import Dialog from '../../ui/Dialog'
import Button from '../../ui/Button'
import TextField from '../../ui/TextField'
import { focusRing } from '../../ui/focusRing'
import { cleanSid } from '../OrgProfile/orgProfileFacts'

// Create an org by proving you run it on RSI: get a key, put it in the org's
// charter, then check. The logic is the old page's; the steps are the kit's.

const LINK = `rounded text-ink underline underline-offset-2 hover:no-underline ${focusRing}`

export default function CreateOrgDialog({ open, onOpenChange, onCreated }) {
  const navigate = useNavigate()
  const [step, setStep] = useState('input')
  const [sid, setSid] = useState('')
  const [key, setKey] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notYet, setNotYet] = useState(null)
  const [copied, setCopied] = useState(false)

  // A started check survives a reload, but the key is not sent back: it has to be made again.
  const { data: pending } = useOrgVerificationStatus()
  useEffect(() => {
    if (pending?.pending && open) {
      setSid(pending.rsiSid || '')
      setStep('input')
    }
  }, [pending, open])

  async function makeKey() {
    if (!sid) return
    setBusy(true)
    setError('')
    try {
      const data = await generateOrgVerification(sid)
      setKey(data.verification_key)
      setStep('key')
    } catch (err) {
      console.error('Create org: making the key failed', err)
      setError(err.message || 'The key could not be made. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function check() {
    setBusy(true)
    setError('')
    setNotYet(null)
    try {
      const data = await checkOrgVerification()
      if (data.verified) {
        onOpenChange(false)
        onCreated?.()
        navigate(`/orgs/${data.slug}`)
      } else {
        setNotYet(data.message || 'The key is not in the charter yet.')
      }
    } catch (err) {
      console.error('Create org: the check failed', err)
      setError(err.message || 'The check failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(key)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error('Create org: copying the key failed', err)
    }
  }

  function startOver() {
    setStep('input')
    setKey(null)
    setNotYet(null)
    setError('')
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      sheetOnPhone
      title="Create an org"
      description="Prove you run an RSI org by putting a key in its charter. SC Bridge then makes the org from its RSI page."
    >
      <div className="mt-4 space-y-4">
        {step === 'input' && (
          <>
            <TextField
              label="The org's RSI SID"
              value={sid}
              onChange={(v) => setSid(cleanSid(v))}
              placeholder="EXLS"
              maxLength={20}
              autoComplete="off"
            />
            <p className="text-sm text-ink-muted">
              The short code in the org's address on{' '}
              <a href="https://robertsspaceindustries.com/en/orgs" target="_blank" rel="noopener noreferrer" className={LINK}>robertsspaceindustries.com/orgs</a>.
            </p>
            <Button onClick={makeKey} disabled={!sid || busy}>{busy ? 'Making the key…' : 'Make a key'}</Button>
          </>
        )}

        {step === 'key' && key && (
          <>
            <div className="space-y-2">
              <p className="text-sm text-ink-muted">Your key</p>
              <div className="flex flex-wrap items-center gap-3">
                <code data-code className="min-w-0 flex-1 break-all rounded-lg border border-line bg-surface-raised px-3 py-2 font-mono text-base text-ink">{key}</code>
                <Button variant="secondary" onClick={copy}>{copied ? 'Copied' : 'Copy the key'}</Button>
              </div>
            </div>
            <ol className="list-decimal space-y-2 pl-6 text-base text-ink">
              <li>
                Open{' '}
                <a href={`https://robertsspaceindustries.com/en/orgs/${sid}`} target="_blank" rel="noopener noreferrer" className={LINK}>{sid} on RSI</a>.
              </li>
              <li>Edit the org and paste the key anywhere in its Charter.</li>
              <li>Save on RSI, then check here.</li>
            </ol>
            <div className="flex flex-wrap gap-3">
              <Button onClick={check} disabled={busy}>{busy ? 'Checking RSI…' : 'Check the charter'}</Button>
              <Button variant="quiet" onClick={startOver}>Start over</Button>
            </div>
          </>
        )}

        {notYet && <p role="status" className="rounded-lg border border-line px-3 py-2 text-base text-ink">{notYet}</p>}
        {error && <p role="alert" className="rounded-lg border border-line px-3 py-2 text-base text-ink">{error}</p>}
      </div>
    </Dialog>
  )
}
