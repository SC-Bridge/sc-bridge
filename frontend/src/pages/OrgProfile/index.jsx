import { useCallback, useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useOrgProfile, useStatus } from '../../hooks/useAPI'
import PageHeader from '../../ui/PageHeader'
import Breadcrumb from '../../ui/Breadcrumb'
import Tabs from '../../ui/Tabs'
import Tag from '../../ui/Tag'
import LinkButton from '../../ui/LinkButton'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { focusRing } from '../../ui/focusRing'
import OrgOpsList from '../OrgOps/index'
import CreateOp from '../OrgOps/CreateOp'
import OrgFleet from './OrgFleet'
import OrgMembers from './OrgMembers'
import OrgAnalysis from './OrgAnalysis'
import OrgAbout from './OrgAbout'
import { memberLine, orgLinks, profileTabs } from './orgProfileFacts'

// /orgs/:slug: an org its members see (UX overhaul plan 49). Its header, then
// tabs kept in ?tab: Fleet (the default, no param), Ops (behind its flag),
// Members, Analysis and About. Org Ops itself is plan 51 and renders as it is.

function OrgHeader({ org, slug }) {
  const canManage = org.callerRole === 'owner' || org.callerRole === 'admin'
  const links = orgLinks(org)
  return (
    <div className="space-y-4">
      {org.rsi_banner_url && (
        <img src={org.rsi_banner_url} alt="" className="h-32 w-full rounded-2xl border border-line object-cover sm:h-40" />
      )}
      <div className="flex flex-wrap items-start gap-4">
        {org.logo && <img src={org.logo} alt="" className="size-16 shrink-0 rounded-xl border border-line object-cover" />}
        <PageHeader
          className="min-w-0 flex-1"
          title={org.name}
          description={org.description || undefined}
          actions={canManage ? <LinkButton to={`/orgs/${slug}/settings`}>Org settings</LinkButton> : undefined}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {org.verified_at && <Tag strong title="The org's owner proved on RSI that they run it">Verified on RSI</Tag>}
        <p className="text-base text-ink-muted">{memberLine(org)}</p>
      </div>
      {links.length > 0 && (
        <ul aria-label="The org's links" className="flex flex-wrap gap-x-5 gap-y-2 text-base">
          {links.map((l) => (
            <li key={l.label}>
              <a href={l.href} target="_blank" rel="noopener noreferrer" className={`rounded text-ink underline underline-offset-2 hover:no-underline ${focusRing}`}>{l.label}</a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function OrgProfile() {
  const { slug } = useParams()
  const { data: org, loading, error, errorStatus, refetch } = useOrgProfile(slug)
  const { data: status } = useStatus()
  const [showCreateOp, setShowCreateOp] = useState(false)
  const [params, setParams] = useSearchParams()

  const setTab = useCallback((t) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (t === 'fleet') next.delete('tab')
      else next.set('tab', t)
      next.delete('view')
      return next
    }, { replace: true })
  }, [setParams])

  useEffect(() => {
    if (error && errorStatus !== 404) console.error('Org profile did not load', error)
  }, [error, errorStatus])

  // The org's name in the tab while the page is open; the site's title comes back after.
  useEffect(() => {
    if (!org?.name) return undefined
    const before = document.title
    document.title = `${org.name} · SC Bridge`
    return () => { document.title = before }
  }, [org])

  if (loading) return <LoadingState label="Loading the org" />
  if (errorStatus === 404) {
    return (
      <EmptyState
        title="No such org"
        description="It doesn't exist, or you're not one of its members. An org's page is for its members only."
        action={<LinkButton to="/orgs">See your orgs</LinkButton>}
      />
    )
  }
  if (error) return <ErrorState title="The org didn't load" description="Check your connection and try again." onRetry={refetch} />
  if (!org) return null

  const canManage = org.callerRole === 'owner' || org.callerRole === 'admin'
  const tabs = profileTabs(org, status?.features)
  const asked = params.get('tab')
  const active = tabs.some((t) => t.id === asked) ? asked : 'fleet'

  const content = {
    fleet: <OrgFleet slug={slug} orgName={org.name} canManage={canManage} />,
    ops: showCreateOp
      ? <CreateOp slug={slug} onClose={() => setShowCreateOp(false)} />
      : <OrgOpsList slug={slug} callerRole={org.callerRole} onCreateOp={() => setShowCreateOp(true)} />,
    members: <OrgMembers slug={slug} />,
    analysis: <OrgAnalysis slug={slug} />,
    about: <OrgAbout org={org} slug={slug} />,
  }

  return (
    <div className="space-y-8">
      <Breadcrumb items={[{ label: 'Your orgs', to: '/orgs' }, { label: org.name }]} />
      <OrgHeader org={org} slug={slug} />
      <Tabs
        label="About this org"
        tabs={tabs.map((t) => ({ ...t, content: <div className="pt-6">{content[t.id]}</div> }))}
        value={active}
        onChange={setTab}
      />
    </div>
  )
}
