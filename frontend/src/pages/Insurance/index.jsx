import { useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAnalysis, useStatus, useRsiAccounts } from '../../hooks/useAPI'
import AccountFilter from '../../components/AccountFilter'
import useAccountFilter from '../../hooks/useAccountFilter'
import Button from '../../ui/Button'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import FilterBar from '../../ui/FilterBar'
import LinkButton from '../../ui/LinkButton'
import LoadingState from '../../ui/LoadingState'
import PageHeader from '../../ui/PageHeader'
import Pill from '../../ui/Pill'
import SearchField from '../../ui/SearchField'
import Select from '../../ui/Select'
import { focusRing } from '../../ui/focusRing'
import InsuranceRow from './InsuranceRow'
import { KINDS, PARAM_FOR_KIND, groupShips, matches, readFilters, shipCount, shipRows } from './insuranceList'

const PILL_LABEL = { lifetime: 'Lifetime', limited: 'Limited', unknown: 'Not known' }
const WARBOND_CHOICES = [
  { value: 'all', label: 'Any pledge' },
  { value: 'warbond', label: 'Warbond only' },
  { value: 'nonwarbond', label: 'Not warbond' },
]
const GROUP_NOTE = {
  limited: 'Shortest cover first.',
  unknown: 'Your last sync did not say what insurance these ships have.',
}

/**
 * /insurance (UX overhaul plan 44): the insurance on every ship the player
 * owns, grouped Lifetime, Limited (shortest cover first) and Not known.
 * Insurance kind (?lti=lti|nonlti|unknown, the old page's values), warbond
 * (?warbond) and search (?q) live in the address; the account filter (?accts)
 * narrows the request.
 */
export default function Insurance() {
  const { data: appStatus, loading: statusLoading } = useStatus()
  const { data: rsiAccountsData, error: rsiAccountsError } = useRsiAccounts({ skip: !appStatus?.features?.multiAccount })
  const rsiAccounts = rsiAccountsData?.accounts
  const accountFilter = useAccountFilter(rsiAccounts)
  // Hold the analysis request until the account list has settled, so a plain
  // (all-accounts) request never races the narrowed one.
  const waitingForAccounts = statusLoading || (!!appStatus?.features?.multiAccount && !rsiAccountsData && !rsiAccountsError)
  const { data: analysis, loading: analysisLoading, error, refetch } = useAnalysis({ accounts: accountFilter.apiParam, skip: waitingForAccounts })
  const loading = analysisLoading || waitingForAccounts
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = readFilters(searchParams)

  function set(patch) {
    setSearchParams((prev) => {
      for (const [k, v] of Object.entries(patch)) {
        if (!v || v === 'all') prev.delete(k)
        else prev.set(k, v)
      }
      return prev
    }, { replace: true })
  }

  const rows = useMemo(() => shipRows(analysis?.insurance_summary), [analysis])
  const counts = useMemo(() => {
    const c = { lifetime: 0, limited: 0, unknown: 0 }
    for (const r of rows) c[r.kind] += 1
    return c
  }, [rows])
  const shown = rows.filter((r) => matches(r, filters))
  const groups = groupShips(shown)

  useEffect(() => { if (error) console.error('[insurance] the analysis did not load', error) }, [error])

  if (loading) return <LoadingState label="Loading your insurance" />
  if (error) {
    return <ErrorState title="Your insurance didn't load" description="Check your connection and try again." onRetry={refetch} />
  }

  const empty = rows.length === 0
  const clearFilters = () => set({ lti: '', warbond: '', q: '' })
  const warbondControl = (
    <Select label="Warbond" value={filters.warbond} onChange={(v) => set({ warbond: v })} options={WARBOND_CHOICES} />
  )

  return (
    <div className="space-y-8">
      <PageHeader
        title="Insurance"
        description={empty
          ? 'The insurance on every ship you own.'
          : `${counts.lifetime.toLocaleString('en-US')} of ${shipCount(rows.length)} have lifetime insurance.`}
      />

      <AccountFilter accounts={rsiAccounts} filter={accountFilter} />

      {empty ? (
        <EmptyState
          title="No ships to show yet"
          description="Sync your hangar to see the insurance, pledge and pledge date of every ship you own."
          action={<LinkButton to="/sync-import" variant="primary">Sync your hangar</LinkButton>}
        />
      ) : (
        <div className="space-y-6">
          <div role="group" aria-label="Insurance" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
            <Pill selected={filters.kind === 'all'} onClick={() => set({ lti: '' })} className="shrink-0">
              All <span className="text-ink-muted">{rows.length.toLocaleString('en-US')}</span>
            </Pill>
            {KINDS.filter((k) => counts[k] > 0).map((k) => (
              <Pill key={k} selected={filters.kind === k} onClick={() => set({ lti: PARAM_FOR_KIND[k] })} className="shrink-0">
                {PILL_LABEL[k]} <span className="text-ink-muted">{counts[k].toLocaleString('en-US')}</span>
              </Pill>
            ))}
          </div>

          <div className="space-y-4">
            <SearchField
              label="Search your insured ships"
              placeholder="Ship, name or pledge"
              value={filters.q}
              onChange={(v) => set({ q: v })}
              className="w-full sm:max-w-md"
            />
            <FilterBar filters={warbondControl} activeCount={filters.warbond !== 'all' ? 1 : 0} />
          </div>

          <p className="text-sm text-ink-muted" aria-live="polite">
            {shown.length === rows.length ? shipCount(rows.length) : `${shown.length.toLocaleString('en-US')} of ${shipCount(rows.length)}`}
          </p>

          {groups.length === 0 ? (
            <EmptyState
              title="Nothing matches"
              description="Try a different search, or clear the filters to see every ship."
              action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
            />
          ) : (
            groups.map((g) => (
              <section key={g.kind} aria-labelledby={`insurance-${g.kind}`} className="space-y-2">
                <h2 id={`insurance-${g.kind}`} className="font-wide text-lg font-semibold text-ink">
                  {`${g.title} (${g.ships.length.toLocaleString('en-US')})`}
                </h2>
                {GROUP_NOTE[g.kind] && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
                    <p>{GROUP_NOTE[g.kind]}</p>
                    {g.kind === 'unknown' && (
                      <Link to="/sync-import" className={`rounded text-accent underline underline-offset-4 ${focusRing}`}>Sync your hangar</Link>
                    )}
                  </div>
                )}
                <ul aria-label={g.title} className="divide-y divide-line rounded-xl border border-line bg-surface-card px-4">
                  {g.ships.map((ship) => <InsuranceRow key={ship.key} ship={ship} accounts={rsiAccounts} />)}
                </ul>
              </section>
            ))
          )}
        </div>
      )}
    </div>
  )
}
