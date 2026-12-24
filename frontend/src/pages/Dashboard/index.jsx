import React, { useEffect } from 'react'
import { useSession } from '../../lib/auth-client'
import { useStatus, useAnalysis, useRsiAccounts } from '../../hooks/useAPI'
import useAccountFilter from '../../hooks/useAccountFilter'
import useValueMode from '../../hooks/useValueMode'
import AccountFilter from '../../components/AccountFilter'
import PrivacyMask from '../../components/PrivacyMask'
import PageHeader from '../../ui/PageHeader'
import KeyNumbers from '../../ui/KeyNumbers'
import Segmented from '../../ui/Segmented'
import Tile from '../../ui/Tile'
import ShareBars from '../../ui/ShareBars'
import LinkList from '../../ui/LinkList'
import LinkButton from '../../ui/LinkButton'
import EmptyState from '../../ui/EmptyState'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import { fleetTiles, sizeShares, roleShares, overviewNumbers, money, count } from './hangarOverview'

// `/`, the My hangar overview (UX overhaul plan 40). Signed in: the fleet at a
// glance. Signed out: what My hangar does and a way to sign in.

const TILES_SHOWN = 12

const MORE = [
  { key: 'fleet', label: 'Fleet', to: '/fleet', detail: 'Every ship you own, with its insurance, pledge and paint' },
  { key: 'hangar', label: 'Hangar', to: '/hangar', detail: 'Your pledges, buy-backs and upgrades' },
  { key: 'insurance', label: 'Insurance', to: '/insurance', detail: 'Which ships have lifetime insurance and which do not' },
  { key: 'insights', label: 'Insights', to: '/insights', detail: 'Gaps and overlaps in what your fleet can do' },
  { key: 'sync', label: 'Sync and import', to: '/sync-import', detail: 'Bring your RSI hangar up to date' },
]

const WHAT_YOU_GET = [
  'Your whole fleet in one place, synced from your RSI hangar with the SC Bridge Sync extension',
  'What your fleet is worth, as pledged or as it would melt',
  'Which ships have lifetime insurance and which do not',
  'Gaps and overlaps in the roles your fleet covers',
]

function SignedOut() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="My hangar"
        description="Sync your RSI hangar and see your fleet at a glance: every ship, what it is worth and how it is insured."
        actions={(
          <>
            <LinkButton to="/login" variant="primary">Sign in</LinkButton>
            <LinkButton to="/register">Create an account</LinkButton>
          </>
        )}
      />
      <section aria-labelledby="what-you-get" className="space-y-3">
        <h2 id="what-you-get" className="font-wide text-lg font-semibold text-ink">What you get</h2>
        <ul aria-label="What you get" className="max-w-prose list-disc space-y-2 pl-6 text-base text-ink-muted">
          {WHAT_YOU_GET.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </section>
    </div>
  )
}

function FleetValue({ overview }) {
  const { isMelt, valueMode, setValueMode } = useValueMode()
  // Null melt means the account has no pledge rows: nothing is known about
  // what can be reclaimed, so the choice is hidden rather than showing $0.
  const meltKnown = overview.total_melt_value != null
  const showMelt = isMelt && meltKnown
  const pledged = overview.total_pledge_value || 0
  const shown = showMelt ? overview.total_melt_value || 0 : pledged
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1">
        <h2 className="text-base text-ink-muted">{showMelt ? 'Melt value' : 'Fleet value'}</h2>
        <p className="font-wide text-2xl font-semibold text-ink sm:text-3xl">
          <PrivacyMask placeholder="$•••••" value={shown}>{money(shown)}</PrivacyMask>
        </p>
        <p className="text-sm text-ink-muted">
          {showMelt ? <>of <PrivacyMask placeholder="$•••••" value={pledged}>{money(pledged)}</PrivacyMask> pledged</> : 'What your pledges cost'}
        </p>
      </div>
      {meltKnown && (
        <Segmented
          label="Show the fleet value as"
          options={[{ value: 'pledge', label: 'Pledge' }, { value: 'melt', label: 'Melt' }]}
          value={valueMode}
          onChange={setValueMode}
        />
      )}
    </div>
  )
}

function Section({ id, title, children }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="font-wide text-lg font-semibold text-ink">{title}</h2>
      {children}
    </section>
  )
}

export default function Dashboard() {
  const { data: session, isPending: sessionPending } = useSession()
  const isLoggedIn = !!session?.user
  const { data: status, loading: statusLoading, error: statusError } = useStatus()
  const { data: rsiAccountsData, error: rsiAccountsError } = useRsiAccounts({ skip: !isLoggedIn || !status?.features?.multiAccount })
  const rsiAccounts = rsiAccountsData?.accounts
  const accountFilter = useAccountFilter(rsiAccounts)
  // Hold the analysis request until the account list has settled, so a plain
  // (all-accounts) request never races the narrowed one.
  const waitingForAccounts = statusLoading || (isLoggedIn && !!status?.features?.multiAccount && !rsiAccountsData && !rsiAccountsError)
  const { data: analysis, loading: analysisFetching, error: analysisError, refetch } = useAnalysis({ accounts: accountFilter.apiParam, skip: !isLoggedIn || waitingForAccounts })
  const analysisLoading = analysisFetching || waitingForAccounts

  // A 401 from analysis during sign-out (before the session updates) is
  // expected, so only a signed-in failure counts.
  const failed = isLoggedIn && (statusError || analysisError)
  useEffect(() => {
    if (failed) console.error('My hangar: request failed', statusError || analysisError)
  }, [failed, statusError, analysisError])

  if (sessionPending) return <LoadingState shape="grid" label="Loading your hangar" />
  if (!isLoggedIn) return <SignedOut />
  if (statusLoading || analysisLoading) return <LoadingState shape="grid" label="Loading your hangar" />
  if (failed) {
    return (
      <ErrorState
        title="Your hangar didn't load"
        description="Check your connection and try again."
        onRetry={() => { if (analysisError && refetch) refetch(); else window.location.reload() }}
      />
    )
  }

  const overview = analysis?.overview || {}
  const total = overview.total_vehicles || 0
  const tiles = fleetTiles(analysis?.ships)
  const header = <PageHeader title="My hangar" description={`${count(total, 'ship')} in fleet.`} />

  if (total === 0) {
    return (
      <div className="space-y-8">
        {header}
        <AccountFilter accounts={rsiAccounts} filter={accountFilter} />
        <EmptyState
          title="Your hangar is empty"
          description="Install the SC Bridge Sync extension and sync your RSI hangar to see your ships here."
          action={<LinkButton to="/sync-import" variant="primary">Sync your hangar</LinkButton>}
        />
        <Section id="more-empty" title="While you wait">
          <LinkList
            label="While you wait"
            items={[
              { key: 'ships', label: 'Ship database', to: '/ships', detail: `${(status?.ships || 0).toLocaleString()} ships with specs, loadouts and paints` },
              { key: 'loot', label: 'Item finder', to: '/loot', detail: 'Weapons, armour and gear, and where to find them' },
            ]}
          />
        </Section>
      </div>
    )
  }

  return (
    <div className="space-y-10">
      {header}
      <AccountFilter accounts={rsiAccounts} filter={accountFilter} />

      <section aria-label="Your fleet in numbers" className="space-y-6 rounded-2xl border border-line bg-surface-card p-6">
        <FleetValue overview={overview} />
        <KeyNumbers items={overviewNumbers(overview)} size="lg" />
      </section>

      <Section id="your-ships" title="Your ships">
        <ul aria-label="Your ships" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {tiles.slice(0, TILES_SHOWN).map(({ key, ...tile }) => (
            <li key={key}><Tile {...tile} className="h-full" /></li>
          ))}
        </ul>
        {tiles.length > TILES_SHOWN && <LinkButton to="/fleet">{`See all ${count(total, 'ship')}`}</LinkButton>}
      </Section>

      <div className="grid gap-10 lg:grid-cols-2">
        <Section id="by-size" title="By size">
          <ShareBars label="Ships by size" items={sizeShares(analysis?.size_distribution)} />
        </Section>
        <Section id="by-role" title="By role">
          <ShareBars label="Ships by role" items={roleShares(analysis?.role_categories)} />
        </Section>
      </div>

      <Section id="more" title="More in My hangar">
        <LinkList label="More in My hangar" items={MORE} />
      </Section>
    </div>
  )
}
