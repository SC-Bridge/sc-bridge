import { useCallback, useEffect, useState } from 'react'
import { User } from 'lucide-react'
import { authClient } from '../../lib/auth-client'
import Section from '../Settings/Section'
import Button from '../../ui/Button'
import TextField from '../../ui/TextField'
import Checkbox from '../../ui/Checkbox'
import FileDrop from '../../ui/FileDrop'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { Message, ok, failed } from './accountParts'
import { getAvatarInfo, setAvatarSource, removeAvatar, setGravatarOptOut, uploadAvatar } from './accountApi'

// Refresh the session so the header shows the new name or picture.
const refreshSession = () => authClient.getSession({ fetchOptions: { cache: 'no-store' } })

export default function ProfileTab({ user, emailChanged = false }) {
  return (
    <div className="space-y-6">
      <PictureSection />
      <NameSection user={user} />
      <EmailSection user={user} emailChanged={emailChanged} />
    </div>
  )
}

function PictureSection() {
  const [info, setInfo] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      setInfo(await getAvatarInfo())
    } catch (err) {
      setLoadError(err)
    }
  }, [])
  useEffect(() => { load() }, [load])

  const run = async (fn, done) => {
    setBusy(true)
    setResult(null)
    try {
      const data = await fn()
      setInfo((prev) => ({ ...prev, ...data }))
      setResult(ok(done))
      await refreshSession()
    } catch (err) {
      setResult(failed(err, 'That didn’t work. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  const useSource = (source) => run(async () => {
    const data = await setAvatarSource(source)
    return { userImage: data.image }
  }, source === 'gravatar' ? 'Your Gravatar is now your picture.' : 'Your RSI picture is now your picture.')

  const useDefault = () => run(async () => {
    await removeAvatar()
    return { userImage: null }
  }, 'You’re back to the default picture.')

  const upload = (file) => run(async () => {
    const data = await uploadAvatar(file)
    return { userImage: data.image }
  }, 'Your picture is uploaded.')

  const optOut = (value) => run(async () => {
    await setGravatarOptOut(value)
    if (!value) return getAvatarInfo()
    return { gravatarOptedOut: true, gravatarUrl: null }
  }, value ? 'SC Bridge won’t use your Gravatar.' : 'SC Bridge may use your Gravatar again.')

  return (
    <Section id="account-picture" title="Picture" description="Shown beside your name in the header and to your orgs.">
      {loadError && <ErrorState title="Your picture didn’t load" description={loadError.message} onRetry={load} />}
      {!loadError && !info && <LoadingState label="Loading your picture" />}
      {info && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-surface-raised">
              {info.userImage
                ? <img src={info.userImage} alt="Your picture" className="h-full w-full object-cover" />
                : <User className="h-8 w-8 text-ink-muted" aria-label="Default picture" role="img" />}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={busy || !info.userImage} onClick={useDefault}>Use the default picture</Button>
              {info.gravatarUrl && !info.gravatarOptedOut && (
                <Button variant="secondary" disabled={busy} onClick={() => useSource('gravatar')}>Use your Gravatar</Button>
              )}
              {info.rsiAvatarUrl && (
                <Button variant="secondary" disabled={busy} onClick={() => useSource('rsi')}>Use your RSI picture</Button>
              )}
            </div>
          </div>
          <FileDrop
            label="Upload a picture"
            hint="JPEG, PNG, WebP or GIF. It’s shrunk to 512 px."
            accept="image/jpeg,image/png,image/webp,image/gif"
            onFile={upload}
            className="max-w-lg"
          />
          {(info.gravatarUrl || info.gravatarOptedOut) && (
            <Checkbox label="Never use my Gravatar" checked={!!info.gravatarOptedOut} disabled={busy} onChange={optOut} />
          )}
          <Message result={result} />
        </div>
      )}
    </Section>
  )
}

function NameSection({ user }) {
  const [name, setName] = useState(user.name || '')
  const [saved, setSaved] = useState(user.name || '')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setResult(null)
    try {
      const res = await authClient.updateUser({ name: name.trim() })
      if (res?.error) throw new Error(res.error.message || 'Your name wasn’t saved.')
      setSaved(name.trim())
      setResult(ok('Your name is saved.'))
      await refreshSession()
    } catch (err) {
      setResult(failed(err, 'Your name wasn’t saved.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section id="account-name" title="Your name" description="What SC Bridge and your orgs call you.">
      <form onSubmit={save} className="max-w-md space-y-3">
        <TextField label="Display name" value={name} onChange={setName} maxLength={60} autoComplete="nickname" />
        <Button type="submit" disabled={busy || !name.trim() || name.trim() === saved}>Save name</Button>
        <Message result={result} />
      </form>
    </Section>
  )
}

function EmailSection({ user, emailChanged }) {
  const [editing, setEditing] = useState(false)
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(emailChanged ? ok('Your email address is changed.') : null)

  const send = async (e) => {
    e.preventDefault()
    const next = email.trim()
    setBusy(true)
    setResult(null)
    try {
      const res = await authClient.changeEmail({ newEmail: next, callbackURL: '/account?emailChanged=true' })
      if (res?.error) throw new Error(res.error.message || 'The link wasn’t sent.')
      setEditing(false)
      setEmail('')
      setResult(ok(`We sent a link to ${next}. Open it to confirm the change.`))
    } catch (err) {
      setResult(failed(err, 'The link wasn’t sent.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section id="account-email" title="Email">
      <p className="text-base text-ink">Your email is <span className="break-all">{user.email}</span>.</p>
      {editing ? (
        <form onSubmit={send} className="max-w-md space-y-3">
          <TextField label="New email address" type="email" value={email} onChange={setEmail} autoComplete="email" required />
          <p className="text-base text-ink-muted">We send a link to the new address. The change takes effect when you open it.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || !email.trim() || email.trim() === user.email}>Send the link</Button>
            <Button variant="quiet" onClick={() => { setEditing(false); setEmail('') }}>Cancel</Button>
          </div>
        </form>
      ) : (
        <Button variant="secondary" onClick={() => { setEditing(true); setResult(null) }}>Change email</Button>
      )}
      <Message result={result} />
    </Section>
  )
}
