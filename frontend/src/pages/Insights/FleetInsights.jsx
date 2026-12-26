import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAnalysis, useStatus, useRsiAccounts } from '../../hooks/useAPI'
import useAccountFilter from '../../hooks/useAccountFilter'
import AccountFilter from '../../components/AccountFilter'
import KeyNumbers from '../../ui/KeyNumbers'
import ShareBars from '../../ui/ShareBars'
import Disclosure from '../../ui/Disclosure'
import Tag from '../../ui/Tag'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import LinkButton from '../../ui/LinkButton'
import { focusRing } from '../../ui/focusRing'
import { overviewNumbers, sizeShares, roleShares } from '../Dashboard/hangarOverview'
import { roleShips, gapRows, overlapGroups, insuranceNumbers, costlyWithoutLifetime, shipCount } from './insightsFacts'

// The Fleet tab of Insights (/insights): what the fleet is made of, the roles
// it lacks, ships that do the same job, and how it is insured. Charts are
// one-colour bars with the numbers in words beside them (UX overhaul plan 45).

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

export default function FleetInsights() {
  const { data: status, loading: statusLoading } = useStatus()
  const { data: rsiAccountsData, error: rsiAccountsError } = useRsiAccounts({ skip: !status?.features?.multiAccount })
  const rsiAccounts = rsiAccountsData?.accounts
  const accountFilter = useAccountFilter(rsiAccounts)
  // Hold the analysis request until the account list has settled, so a plain
  // (all-accounts) request never races the narrowed one.
  const waitingForAccounts = statusLoading || (!!status?.features?.multiAccount && !rsiAccountsData && !rsiAccountsError)
  const { data: analysis, loading: analysisLoading, error, refetch } = useAnalysis({ accounts: accountFilter.apiParam, skip: waitingForAccounts })

  useEffect(() => {
    if (error) console.error('Insights: analysis request failed', error)
  }, [error])

  if (analysisLoading || waitingForAccounts) return <LoadingState shape="grid" label="Reading your fleet" />
  if (error) {
    return <ErrorState title="Your fleet didn't load" description="Check your connection and try again." onRetry={refetch} />
  }

  const overview = analysis?.overview || {}
  const total = overview.total_vehicles || 0
  const filter = <AccountFilter accounts={rsiAccounts} filter={accountFilter} />

  if (total === 0) {
    return (
      <div className="space-y-6">
        {filter}
        <EmptyState
          title="Your fleet is empty"
          description="Sync your RSI hangar with the SC Bridge Sync extension to see what your fleet covers, what it lacks and how it is insured."
          action={<LinkButton to="/sync-import" variant="primary">Sync your hangar</LinkButton>}
        />
      </div>
    )
  }

  const roles = roleShips(analysis?.role_categories)
  const gaps = gapRows(analysis?.gap_analysis)
  const overlaps = overlapGroups(analysis?.redundancies)
  const ins = analysis?.insurance_summary || {}
  const costly = costlyWithoutLifetime(ins.non_lti_ships)

  return (
    <div className="space-y-10">
      {filter}
      <KeyNumbers items={overviewNumbers(overview)} size="lg" />

      <div className="grid gap-10 lg:grid-cols-2">
        <Section id="by-size" title="Ships by size">
          <ShareBars label="Ships by size" items={sizeShares(analysis?.size_distribution)} />
        </Section>
        <Section id="by-role" title="Ships by role">
          <ShareBars label="Ships by role" items={roleShares(analysis?.role_categories)} />
        </Section>
      </div>

      <Section id="role-ships" title="Which ships fill each role" description="A ship can fill more than one role.">
        <ul aria-label="Which ships fill each role" className="space-y-2">
          {roles.map((r) => (
            <li key={r.role}>
              <Disclosure summary={r.role} detail={shipCount(r.count)}>
                <ul className="list-disc space-y-1 pl-6 text-base text-ink">
                  {r.ships.map((s) => <li key={s}>{s}</li>)}
                </ul>
              </Disclosure>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        id="gaps"
        title="Roles your fleet lacks"
        description={gaps.length > 0 ? 'Jobs none of your ships are built for, with ships that do them.' : undefined}
      >
        {gaps.length === 0 ? (
          <p className="text-base text-ink-muted">Your fleet covers every role we check for.</p>
        ) : (
          <ul aria-label="Roles your fleet lacks" className="grid gap-4 md:grid-cols-2">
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

      <Section
        id="overlaps"
        title="Ships that do the same job"
        description={overlaps.length > 0 ? 'Worth a look if you are thinking of melting a ship. Each ship opens its loadout.' : undefined}
      >
        {overlaps.length === 0 ? (
          <p className="text-base text-ink-muted">No two of your ships do quite the same job.</p>
        ) : (
          <ul aria-label="Ships that do the same job" className="space-y-2">
            {overlaps.map((o) => (
              <li key={o.role}>
                <Disclosure summary={o.role} detail={shipCount(o.count)}>
                  <ul className="space-y-1 text-base">
                    {o.ships.map((s) => <li key={s.name}><ShipLink to={s.to}>{s.label}</ShipLink></li>)}
                  </ul>
                </Disclosure>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section id="insurance" title="Insurance">
        <KeyNumbers items={insuranceNumbers(overview)} />
        {costly.length > 0 && (
          <div className="space-y-2 rounded-2xl border border-line bg-surface-card p-5">
            <h3 className="text-base font-semibold text-ink">{`${shipCount(costly.length)} pledged for over $200 without lifetime insurance`}</h3>
            <ul className="list-disc space-y-1 pl-6 text-base text-ink">
              {costly.map((name, i) => <li key={`${name}-${i}`}>{name}</li>)}
            </ul>
          </div>
        )}
        <LinkButton to="/insurance">See every ship's insurance</LinkButton>
      </Section>
    </div>
  )
}
