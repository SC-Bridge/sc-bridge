import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useOrgAnalysis } from '../../hooks/useAPI'
import KeyNumbers from '../../ui/KeyNumbers'
import ShareBars from '../../ui/ShareBars'
import Disclosure from '../../ui/Disclosure'
import Tag from '../../ui/Tag'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { focusRing } from '../../ui/focusRing'
import { overviewNumbers, sizeShares, roleShares } from '../Dashboard/hangarOverview'
import { gapRows, shipCount } from '../Insights/insightsFacts'
import { overlapRows } from './orgProfileFacts'

// What the org's combined fleet covers: the same reading as the Fleet tab of
// Insights, over every ship the members share with the org.

const LINK = `text-ink underline underline-offset-2 hover:no-underline ${focusRing}`

function Section({ id, title, description, children }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <div className="space-y-1">
        <h2 id={id} className="font-wide text-lg font-semibold text-ink">{title}</h2>
        {description && <p className="max-w-prose text-base text-ink-muted">{description}</p>}
      </div>
      {children}
    </section>
  )
}

function ShipLink({ to, children }) {
  return to ? <Link to={to} className={LINK}>{children}</Link> : <span className="text-ink">{children}</span>
}

export default function OrgAnalysis({ slug }) {
  const { data, loading, error, refetch } = useOrgAnalysis(slug)

  useEffect(() => {
    if (error) console.error('Org analysis did not load', error)
  }, [error])

  if (loading) return <LoadingState label="Reading the org's fleet" />
  if (error) return <ErrorState title="The analysis didn't load" description="Check your connection and try again." onRetry={refetch} />

  const overview = data?.overview || {}
  if (!overview.total_vehicles) {
    return <EmptyState title="Nothing to read yet" description="Once members share ships with the org, this shows what the fleet covers and what it lacks." />
  }

  const gaps = gapRows(data.gap_analysis)
  const overlaps = overlapRows(data.redundancies)

  return (
    <div className="space-y-10">
      <KeyNumbers items={overviewNumbers(overview)} size="lg" />

      <div className="grid gap-10 lg:grid-cols-2">
        <Section id="org-by-size" title="Ships by size">
          <ShareBars label="Ships by size" items={sizeShares(data.size_distribution)} />
        </Section>
        <Section id="org-by-role" title="Ships by role">
          <ShareBars label="Ships by role" items={roleShares(data.role_categories)} />
        </Section>
      </div>

      <Section id="org-gaps" title="Roles the org lacks" description={gaps.length > 0 ? 'Jobs none of the shared ships are built for, with ships that do them.' : undefined}>
        {gaps.length === 0 ? (
          <p className="text-base text-ink-muted">The org's fleet covers every role we check for.</p>
        ) : (
          <ul aria-label="Roles the org lacks" className="grid gap-4 md:grid-cols-2">
            {gaps.map((g) => (
              <li key={g.role} className="space-y-3 rounded-2xl border border-line bg-surface-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-ink">{g.role}</h3>
                  <Tag strong={g.priority === 'High priority'}>{g.priority}</Tag>
                </div>
                {g.description && <p className="text-base text-ink-muted">{g.description}</p>}
                {g.suggestions.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-sm text-ink-muted">Ships to consider</p>
                    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-base">
                      {g.suggestions.map((s) => <li key={s.name}><ShipLink to={s.to}>{s.name}</ShipLink></li>)}
                    </ul>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section id="org-overlaps" title="Ships that do the same job" description={overlaps.length > 0 ? 'Several members flying the same kind of ship.' : undefined}>
        {overlaps.length === 0 ? (
          <p className="text-base text-ink-muted">No two shared ships do quite the same job.</p>
        ) : (
          <ul aria-label="Ships that do the same job" className="space-y-2">
            {overlaps.map((o) => (
              <li key={o.role}>
                <Disclosure summary={o.role} detail={shipCount(o.count)}>
                  <ul className="flex flex-wrap gap-x-4 gap-y-1 text-base">
                    {o.ships.map((s) => <li key={s.name}><ShipLink to={s.to}>{s.label}</ShipLink></li>)}
                  </ul>
                </Disclosure>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  )
}
