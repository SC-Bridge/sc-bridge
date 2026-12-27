import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { signOut } from '../../lib/auth-client'
import Section from '../Settings/Section'
import Button from '../../ui/Button'
import Dialog from '../../ui/Dialog'
import TextField from '../../ui/TextField'
import { Message, ok, failed } from './accountParts'
import { downloadExport, emailExport, deleteAccount } from './accountApi'
import { DELETED_WITH_ACCOUNT, DELETE_WORD } from './accountFacts'

export default function DataPrivacyTab() {
  const [busy, setBusy] = useState(null)
  const [result, setResult] = useState(null)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const run = async (which, fn) => {
    setBusy(which)
    setResult(null)
    try {
      setResult(await fn())
    } catch (err) {
      setResult(failed(err, 'That didn’t work. Try again.'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-6">
      <Section id="data-export" title="Your data" description="Download a copy of everything SC Bridge holds about you, or have it emailed to you.">
        <div className="flex flex-wrap gap-2">
          <Button disabled={!!busy} onClick={() => run('download', async () => { await downloadExport(); return ok('Your data is downloaded.') })}>
            {busy === 'download' ? 'Preparing your data…' : 'Download my data'}
          </Button>
          <Button variant="secondary" disabled={!!busy} onClick={() => run('email', async () => {
            const data = await emailExport()
            return ok(data.message || 'Your data is on its way to your email.')
          })}
          >
            {busy === 'email' ? 'Sending…' : 'Email my data'}
          </Button>
        </div>
        <Message result={result} />
      </Section>

      <Section id="data-delete" title="Delete your account" description="Deleting your account removes it and everything in it for good.">
        <Button variant="secondary" onClick={() => setDeleteOpen(true)}>Delete my account</Button>
      </Section>

      <DeleteAccountDialog open={deleteOpen} onOpenChange={setDeleteOpen} />
    </div>
  )
}

export function DeleteAccountDialog({ open, onOpenChange }) {
  const navigate = useNavigate()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const change = (o) => {
    if (!o) { setTyped(''); setResult(null) }
    onOpenChange(o)
  }

  const remove = async () => {
    setBusy(true)
    setResult(null)
    try {
      await deleteAccount()
      await signOut()
      navigate('/login', { replace: true })
    } catch (err) {
      setResult(failed(err, 'Your account wasn’t deleted.'))
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={change} title="Delete your account?" sheetOnPhone>
      <div className="space-y-4">
        <p className="text-base text-ink">This deletes:</p>
        <ul aria-label="What is deleted" className="list-disc space-y-1 pl-6 text-base text-ink">
          {DELETED_WITH_ACCOUNT.map((line) => <li key={line}>{line}</li>)}
        </ul>
        <p className="text-base text-ink">It can’t be undone. Download your data first if you want a copy.</p>
        <TextField label={`Type ${DELETE_WORD} to confirm`} value={typed} onChange={setTyped} autoComplete="off" />
        <Message result={result} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => change(false)}>Keep my account</Button>
          <Button disabled={busy || typed !== DELETE_WORD} onClick={remove}>{busy ? 'Deleting…' : 'Delete my account'}</Button>
        </div>
      </div>
    </Dialog>
  )
}
