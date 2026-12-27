import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Section from '../Settings/Section'
import Button from '../../ui/Button'
import TextField from '../../ui/TextField'
import Tag from '../../ui/Tag'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { focusRing } from '../../ui/focusRing'
import { authClient } from '../../lib/auth-client'
import { Message, ok, failed } from './accountParts'
import { getRsiProfile, syncRsiProfile, makeVerifyKey, checkVerifyKey, setAvatarSource } from './accountApi'
import { rsiState, rsiFacts, verifiedBy, formatWhen, rsiCitizenUrl, rsiOrgUrl } from './accountFacts'

const RSI_PROFILE_PAGE = 'https://robertsspaceindustries.com/en/account/profile'
const linkClass = `rounded text-ink underline underline-offset-2 hover:no-underline ${focusRing}`

export default function RsiProfileTab({ zone }) {
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [result, setResult] = useState(null)
  const [newKey, setNewKey] = useState(null)
  const [avatarChoice, setAvatarChoice] = useState(false)

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      setData(await getRsiProfile())
    } catch (err) {
      setLoadError(err)
    }
  }, [])
  useEffect(() => { load() }, [load])

  if (loadError) return <ErrorState title="Your RSI profile didn’t load" description={loadError.message} onRetry={load} />
  if (!data) return <LoadingState label="Loading your RSI profile" />

  const { profile, extensionProfile, verification } = data
  const state = rsiState({ profile, extensionProfile, verification, loading: false })
  const facts = rsiFacts(profile, extensionProfile)

  const verify = {
    pendingKey: newKey || verification?.pending_key || null,
    pendingHandle: verification?.pending_handle || null,
    onKey: (key) => setNewKey(key),
    onVerified: async (text) => {
      setNewKey(null)
      setResult(ok(text))
      await load()
    },
  }

  const sync = async () => {
    setResult(null)
    try {
      const res = await syncRsiProfile(facts.handle)
      await load()
      if (res.avatarAutoSet) {
        setResult(ok('Your RSI profile is synced, and your RSI picture is now your picture.'))
        await authClient.getSession({ fetchOptions: { cache: 'no-store' } })
      } else {
        setResult(ok('Your RSI profile is synced.'))
        if (res.gravatarUrl) setAvatarChoice(true)
      }
    } catch (err) {
      setResult(failed(err, 'The RSI sync failed.'))
    }
  }

  return (
    <div className="space-y-6">
      {state === 'verified' && (
        <Section id="rsi-profile" title="Your RSI profile">
          <ProfileCard facts={facts} tag={verifiedBy(verification)} linked />
          {facts.orgs.length > 0 && <OrgList orgs={facts.orgs} />}
          {formatWhen(profile?.fetched_at, zone) && (
            <p className="text-base text-ink-muted">Last synced from RSI {formatWhen(profile.fetched_at, zone)}.</p>
          )}
          <SyncButton onSync={sync} />
          <Message result={result} />
          {avatarChoice && <AvatarChoice onDone={(r) => { setAvatarChoice(false); setResult(r) }} />}
        </Section>
      )}

      {state === 'handle-changed' && (
        <Section id="rsi-profile" title="Verify your new handle">
          <p className="max-w-prose text-base text-ink">
            Your RSI handle has changed since you verified it. Verify {facts.handle} to keep your profile linked.
          </p>
          <VerifyFlow handle={facts.handle} {...verify} />
          <Message result={result} />
        </Section>
      )}

      {state === 'pending' && (
        <Section id="rsi-profile" title="Finish verifying">
          <VerifyFlow handle={verify.pendingHandle} {...verify} />
          <Message result={result} />
        </Section>
      )}

      {state === 'unverified' && (
        <Section id="rsi-profile" title="Your RSI profile">
          <ProfileCard facts={facts} tag="Not verified" />
          <p className="max-w-prose text-base text-ink-muted">
            Your RSI profile is synced but not verified. Verify it to prove the handle is yours.
          </p>
          <VerifyFlow handle={facts.handle} {...verify} />
          <Message result={result} />
        </Section>
      )}

      {state === 'none' && (
        <>
          <p className="max-w-prose text-base text-ink-muted">
            Link your Star Citizen identity to sync your fleet and join your orgs on SC Bridge. There are two ways.
          </p>
          <Section id="rsi-extension" title="Sync with the extension" description="The SC Bridge browser extension reads your RSI hangar and verifies your handle as it syncs.">
            <Link to="/sync-import" className={linkClass}>Get the extension on Sync and import</Link>
          </Section>
          <Section id="rsi-manual" title="Verify by hand" description="Prove the handle is yours by putting a key in the Short Bio on your RSI profile.">
            <VerifyFlow askHandle {...verify} />
            <Message result={result} />
          </Section>
        </>
      )}
    </div>
  )
}

function ProfileCard({ facts, tag, linked = false }) {
  return (
    <div className="flex flex-wrap items-start gap-4">
      {facts.avatar && (
        <img src={facts.avatar} alt="" className="h-16 w-16 shrink-0 rounded-lg border border-line object-cover" />
      )}
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {linked
            ? <a href={rsiCitizenUrl(facts.handle)} target="_blank" rel="noopener noreferrer" className={`font-wide text-lg font-semibold ${linkClass}`}>{facts.handle}</a>
            : <span className="font-wide text-lg font-semibold text-ink">{facts.handle}</span>}
          <Tag strong={linked}>{tag}</Tag>
        </div>
        {facts.displayName && <p className="text-base text-ink">{facts.displayName}</p>}
        {facts.citizenRecord && <p className="text-base text-ink-muted">Citizen record {facts.citizenRecord}</p>}
        {facts.enlisted && <p className="text-base text-ink-muted">Enlisted {facts.enlisted}</p>}
      </div>
    </div>
  )
}

function OrgList({ orgs }) {
  return (
    <div className="space-y-2">
      <h3 className="text-base font-semibold text-ink">Orgs on your RSI profile</h3>
      <ul className="space-y-2">
        {orgs.map((o) => (
          <li key={o.slug} className="flex flex-wrap items-center gap-2 text-base">
            <a href={rsiOrgUrl(o.slug)} target="_blank" rel="noopener noreferrer" className={linkClass}>{o.name}</a>
            {o.is_main && <Tag>Main org</Tag>}
          </li>
        ))}
      </ul>
    </div>
  )
}

function SyncButton({ onSync }) {
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try { await onSync() } finally { setBusy(false) }
  }
  return <Button onClick={run} disabled={busy}>{busy ? 'Syncing…' : 'Sync from RSI'}</Button>
}

// After a sync, a player with both an RSI picture and a Gravatar picks one.
function AvatarChoice({ onDone }) {
  const [busy, setBusy] = useState(false)
  const pick = async (source) => {
    setBusy(true)
    try {
      await setAvatarSource(source)
      await authClient.getSession({ fetchOptions: { cache: 'no-store' } })
      onDone(ok(source === 'rsi' ? 'Your RSI picture is now your picture.' : 'Your Gravatar is now your picture.'))
    } catch (err) {
      onDone(failed(err, 'The picture wasn’t changed.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-3 rounded-lg border border-line bg-surface-raised p-4">
      <p className="text-base text-ink">You have an RSI picture and a Gravatar. Which should SC Bridge use?</p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => pick('rsi')}>Use the RSI picture</Button>
        <Button variant="secondary" disabled={busy} onClick={() => pick('gravatar')}>Use my Gravatar</Button>
        <Button variant="quiet" disabled={busy} onClick={() => onDone(null)}>Keep my current picture</Button>
      </div>
    </div>
  )
}

// Prove a handle: make a key, put it in the RSI Short Bio, then check.
function VerifyFlow({ handle, askHandle = false, pendingKey, pendingHandle, onKey, onVerified }) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [copied, setCopied] = useState(false)
  const target = (askHandle ? typed.trim() : handle) || ''

  const make = async () => {
    setBusy(true)
    setResult(null)
    try {
      const data = await makeVerifyKey(target)
      onKey(data.verification_key)
    } catch (err) {
      setResult(failed(err, 'The key wasn’t made.'))
    } finally {
      setBusy(false)
    }
  }

  const check = async () => {
    setBusy(true)
    setResult(null)
    try {
      const data = await checkVerifyKey()
      if (data.verified) await onVerified(data.message || 'Your RSI handle is verified.')
      else setResult(failed(null, data.message || 'The key isn’t in your Short Bio yet. Save the bio on RSI, then check again.'))
    } catch (err) {
      setResult(failed(err, 'The check failed.'))
    } finally {
      setBusy(false)
    }
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pendingKey)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setResult(failed(null, 'The key couldn’t be copied. Select it and copy it by hand.'))
    }
  }

  if (pendingKey) {
    return (
      <div className="space-y-4">
        {pendingHandle && <p className="text-base text-ink">Verifying {pendingHandle}.</p>}
        <ol className="max-w-prose list-decimal space-y-3 pl-6 text-base text-ink">
          <li className="space-y-2">
            <span>Copy this key.</span>
            <div className="flex flex-wrap items-center gap-2">
              <code data-code className="break-all rounded-lg border border-line bg-surface-raised px-3 py-2 font-mono text-base text-ink select-all">{pendingKey}</code>
              <Button variant="secondary" onClick={copy}>{copied ? 'Copied' : 'Copy the key'}</Button>
            </div>
          </li>
          <li>
            Paste it into the Short Bio on <a href={RSI_PROFILE_PAGE} target="_blank" rel="noopener noreferrer" className={linkClass}>your RSI profile page</a> and save it.
          </li>
          <li className="space-y-2">
            <span>Come back and check.</span>
            <div><Button onClick={check} disabled={busy}>{busy ? 'Checking…' : 'Check my bio'}</Button></div>
          </li>
        </ol>
        <Message result={result} />
      </div>
    )
  }

  return (
    <div className="max-w-md space-y-3">
      {askHandle
        ? <TextField label="Your RSI handle" value={typed} onChange={setTyped} autoComplete="off" />
        : <p className="text-base text-ink">Prove {handle} is yours with a key in your RSI Short Bio.</p>}
      <Button onClick={make} disabled={busy || !target}>{busy ? 'Making a key…' : 'Make a key'}</Button>
      <Message result={result} />
    </div>
  )
}
