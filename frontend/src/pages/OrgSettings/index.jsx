import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useOrgProfile, updateOrgSettings, syncOrgFromRsi } from '../../hooks/useAPI'
import PageHeader from '../../ui/PageHeader'
import Breadcrumb from '../../ui/Breadcrumb'
import Button from '../../ui/Button'
import LinkButton from '../../ui/LinkButton'
import TextField from '../../ui/TextField'
import TextArea from '../../ui/TextArea'
import Tag from '../../ui/Tag'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { syncDate } from '../Import/syncFacts'
import DeleteOrgDialog from './DeleteOrgDialog'
import {
  DESCRIPTION_MAX, LINK_FIELDS, canManage, formErrors, formFrom, isChanged, nextSyncAt, payloadFrom,
} from './orgSettingsFacts'

// /orgs/:slug/settings (UX overhaul plan 50): owners and admins change the
// org's description and links and see the save confirmed. Owners also sync
// the org from RSI and can delete it. Members are told the page is not theirs.

function Section({ id, title, description, children }) {
  return (
    <section aria-labelledby={id} className="space-y-4 rounded-2xl border border-line bg-surface-card p-5">
      <div className="space-y-1">
        <h2 id={id} className="font-wide text-lg font-semibold text-ink">{title}</h2>
        {description && <p className="max-w-prose text-base text-ink-muted">{description}</p>}
      </div>
      {children}
    </section>
  )
}

function Message({ kind, children }) {
  return (
    <p role={kind === 'error' ? 'alert' : 'status'} className="rounded-lg border border-line px-3 py-2 text-base text-ink">
      {children}
    </p>
  )
}

function DetailsForm({ slug, org, onSaved }) {
  const [form, setForm] = useState(() => formFrom(org))
  const [shown, setShown] = useState({})
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState(null)

  useEffect(() => { setForm(formFrom(org)) }, [org])

  const errors = formErrors(form)
  const changed = isChanged(form, org)

  function change(key, value) {
    setForm((f) => ({ ...f, [key]: value }))
    setResult(null)
  }

  async function save(e) {
    e.preventDefault()
    setShown(Object.fromEntries(Object.keys(errors).map((k) => [k, true])))
    if (Object.keys(errors).length > 0) return
    setSaving(true)
    setResult(null)
    try {
      await updateOrgSettings(slug, payloadFrom(form))
      setResult({ kind: 'ok', text: 'Changes saved. The org page shows them now.' })
      onSaved()
    } catch (err) {
      console.error('Org settings: saving failed', err)
      setResult({ kind: 'error', text: err.message ? `Not saved: ${err.message}` : 'Not saved. Try again.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} noValidate className="space-y-5">
      <TextArea
        label="Description"
        value={form.description}
        onChange={(v) => change('description', v)}
        maxLength={DESCRIPTION_MAX}
        rows={4}
        placeholder="What the org does, in a sentence or two"
      />
      {LINK_FIELDS.map((f) => {
        const error = shown[f.key] ? errors[f.key] : null
        return (
          <div key={f.key} className="space-y-1">
            <TextField
              label={f.label}
              type="url"
              inputMode="url"
              value={form[f.key]}
              onChange={(v) => change(f.key, v)}
              onBlur={() => setShown((s) => ({ ...s, [f.key]: true }))}
              placeholder={f.placeholder}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${f.key}-error` : undefined}
            />
            {error && <p id={`${f.key}-error`} className="text-sm text-ink">{error}</p>}
          </div>
        )
      })}
      <p className="text-sm text-ink-muted">Leave a box empty to take that link off the org page.</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving || !changed}>{saving ? 'Saving…' : 'Save changes'}</Button>
        {!changed && !result && <span className="text-sm text-ink-muted">No changes to save</span>}
      </div>
      {result && <Message kind={result.kind}>{result.text}</Message>}
    </form>
  )
}

function SyncFromRsi({ slug, org, onSynced }) {
  const [syncing, setSyncing] = useState(false)
  const [result, setResult] = useState(null)
  const next = nextSyncAt(org.last_synced_at)
  const last = syncDate(org.last_synced_at)

  async function sync() {
    setSyncing(true)
    setResult(null)
    try {
      await syncOrgFromRsi(slug)
      setResult({ kind: 'ok', text: 'Synced from RSI. The org page shows the new details now.' })
      onSynced()
    } catch (err) {
      console.error('Org settings: sync from RSI failed', err)
      setResult({ kind: 'error', text: err.message ? `Not synced: ${err.message}` : 'Not synced. Try again.' })
    } finally {
      setSyncing(false)
    }
  }

  return (
    <Section
      id="org-sync"
      title="Sync from RSI"
      description="Brings in the org's name, logo, banner, focus, history, manifesto and charter from its RSI page. Once an hour at most."
    >
      <p className="text-base text-ink">{last ? `Last synced ${last}.` : 'Not synced from RSI yet.'}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" onClick={sync} disabled={syncing || !!next}>{syncing ? 'Syncing…' : 'Sync now'}</Button>
        {next && <span className="text-sm text-ink-muted">You can sync again after {syncDate(next)}.</span>}
      </div>
      {result && <Message kind={result.kind}>{result.text}</Message>}
    </Section>
  )
}

export default function OrgSettings() {
  const { slug } = useParams()
  const { data: org, loading, error, errorStatus, refetch } = useOrgProfile(slug)

  useEffect(() => {
    if (error && errorStatus !== 404) console.error('Org settings did not load', error)
  }, [error, errorStatus])

  if (loading && !org) return <LoadingState label="Loading org settings" />
  if (errorStatus === 404) {
    return (
      <EmptyState
        title="No such org"
        description="It doesn't exist, or you're not one of its members."
        action={<LinkButton to="/orgs">See your orgs</LinkButton>}
      />
    )
  }
  if (error) return <ErrorState title="Org settings didn't load" description="Check your connection and try again." onRetry={refetch} />
  if (!org) return null

  const crumbs = <Breadcrumb items={[{ label: 'Your orgs', to: '/orgs' }, { label: org.name, to: `/orgs/${slug}` }, { label: 'Settings' }]} />

  if (!canManage(org.callerRole)) {
    return (
      <div className="space-y-8">
        {crumbs}
        <PageHeader title="Org settings" />
        <EmptyState
          title="Only the org's owner and admins can change its settings"
          description="Ask one of them if something on the org page needs changing."
          action={<LinkButton to={`/orgs/${slug}`}>Back to {org.name}</LinkButton>}
        />
      </div>
    )
  }

  const isOwner = org.callerRole === 'owner'

  return (
    <div className="max-w-3xl space-y-8">
      {crumbs}
      <PageHeader title="Org settings" description={`What members see on ${org.name}'s page.`} />
      {org.rsiSid && (
        <div className="flex flex-wrap items-center gap-3">
          {org.verified_at && <Tag strong>Verified on RSI</Tag>}
          <p className="text-base text-ink-muted">RSI org <span className="text-ink">{org.rsiSid}</span></p>
        </div>
      )}

      <Section id="org-details" title="Description and links" description="Shown at the top of the org page.">
        <DetailsForm slug={slug} org={org} onSaved={refetch} />
      </Section>

      {isOwner && org.rsiSid && <SyncFromRsi slug={slug} org={org} onSynced={refetch} />}

      {isOwner && (
        <Section id="org-delete" title="Delete the org" description="Removes the org for every member. Only the owner can do this.">
          <DeleteOrgDialog slug={slug} orgName={org.name} />
        </Section>
      )}
    </div>
  )
}
