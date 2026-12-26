import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useUserOrgs, setPrimaryOrg } from '../../hooks/useAPI'
import PageHeader from '../../ui/PageHeader'
import Button from '../../ui/Button'
import LinkButton from '../../ui/LinkButton'
import Tag from '../../ui/Tag'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { focusRing } from '../../ui/focusRing'
import { orgRows } from '../OrgProfile/orgProfileFacts'
import CreateOrgDialog from './CreateOrgDialog'

// /orgs: the orgs the player is in (UX overhaul plan 49). Each opens its
// profile; one can be the primary org; Create an org proves one on RSI.

function OrgMark({ name, logo }) {
  if (logo) return <img src={logo} alt="" className="size-12 shrink-0 rounded-xl border border-line object-cover" />
  return (
    <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-raised font-wide text-lg text-ink-muted">
      {name[0].toUpperCase()}
    </span>
  )
}

function OrgRow({ org, busy, onMakePrimary }) {
  return (
    <li className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-surface-card p-4">
      <OrgMark name={org.name} logo={org.logo} />
      <div className="min-w-0 flex-1 basis-48 space-y-1">
        <h2 className="font-wide text-lg font-semibold">
          <Link to={org.to} className={`rounded text-ink hover:underline ${focusRing}`}>{org.name}</Link>
        </h2>
        <p className="text-sm text-ink-muted">{org.detail}</p>
        <div className="flex flex-wrap gap-2">
          <Tag strong={org.role === 'Owner'}>{org.role}</Tag>
          {org.verified && <Tag title="The org's owner proved on RSI that they run it">Verified on RSI</Tag>}
          {org.primary && <Tag strong title="Shown first wherever SC Bridge names your org">Primary org</Tag>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {org.rsi && (
          <a href={org.rsi} target="_blank" rel="noopener noreferrer" className={`rounded text-base text-ink underline underline-offset-2 hover:no-underline ${focusRing}`}>
            RSI page<span className="sr-only"> for {org.name}</span>
          </a>
        )}
        {!org.primary && (
          <Button variant="secondary" disabled={busy} onClick={() => onMakePrimary(org.id)}>
            Make primary<span className="sr-only"> org: {org.name}</span>
          </Button>
        )}
      </div>
    </li>
  )
}

export default function Orgs() {
  const { data, loading, error, refetch } = useUserOrgs()
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(null)
  const [primaryError, setPrimaryError] = useState('')
  const rows = useMemo(() => orgRows(data?.orgs, data?.primaryOrgId ?? null), [data])

  useEffect(() => {
    if (error) console.error('Orgs did not load', error)
  }, [error])

  async function makePrimary(orgId) {
    setBusy(orgId)
    setPrimaryError('')
    try {
      await setPrimaryOrg(orgId)
      refetch()
    } catch (err) {
      console.error('Orgs: making the primary org failed', err)
      setPrimaryError('Your primary org was not changed. Try again.')
    } finally {
      setBusy(null)
    }
  }

  const header = (
    <PageHeader
      title="Your orgs"
      description="The Star Citizen orgs you're in on SC Bridge. Each one shows the ships its members share with it."
      actions={<Button onClick={() => setCreating(true)}>Create an org</Button>}
    />
  )
  const dialog = <CreateOrgDialog open={creating} onOpenChange={setCreating} onCreated={refetch} />

  if (loading) return <LoadingState label="Loading your orgs" />
  if (error) return <ErrorState title="Your orgs didn't load" description="Check your connection and try again." onRetry={refetch} />

  return (
    <div className="space-y-8">
      {header}
      {dialog}
      {rows.length === 0 ? (
        <EmptyState
          title="You're not in an org yet"
          description="Sync your RSI profile from your account page and you join any SC Bridge org your RSI profile lists. Or create one for an org you run."
          action={<LinkButton to="/account">Sync your RSI profile</LinkButton>}
        />
      ) : (
        <>
          {primaryError && <p role="alert" className="rounded-lg border border-line px-3 py-2 text-base text-ink">{primaryError}</p>}
          <ul aria-label="Your orgs" className="space-y-3">
            {rows.map((o) => <OrgRow key={o.key} org={o} busy={busy === o.id} onMakePrimary={makePrimary} />)}
          </ul>
          <p className="max-w-prose text-base text-ink-muted">
            Missing an org? <Link to="/account" className={`rounded text-ink underline underline-offset-2 hover:no-underline ${focusRing}`}>Sync your RSI profile</Link> and you join every SC Bridge org it lists.
          </p>
        </>
      )}
    </div>
  )
}
