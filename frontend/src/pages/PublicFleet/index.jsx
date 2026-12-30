import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useSession } from '../../lib/auth-client'
import PageHeader from '../../ui/PageHeader'
import Segmented from '../../ui/Segmented'
import LinkButton from '../../ui/LinkButton'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { focusRing } from '../../ui/focusRing'
import FleetLineup from '../FleetTable/FleetLineup'
import PublicShipRow from './PublicShipRow'
import { readView, shipCount, shipFacts, usableShips } from './publicFleetFacts'
import { lineUpNumbers } from '../../ui/showroomNumbers'

const VIEWS = [
  { value: 'lineup', label: 'Line-up' },
  { value: 'list', label: 'List' },
]

// The slim bar above the page: it has no app shell, so this is the way back
// into SC Bridge.
function BrandBar() {
  const { data: session } = useSession()
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2">
        <Link to="/" className={`flex min-h-11 items-center rounded-lg font-wide text-lg text-ink ${focusRing}`}>SC Bridge</Link>
        <nav aria-label="Account" className="flex flex-wrap gap-2">
          {session?.user ? (
            <LinkButton to="/fleet">Open your fleet</LinkButton>
          ) : (
            <>
              <LinkButton to="/login" variant="primary">Sign in</LinkButton>
              <LinkButton to="/register">Create an account</LinkButton>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}

function Body({ handle }) {
  const [retry, setRetry] = useState(0)
  const [state, setState] = useState({ status: 'loading', data: null })
  const [params, setParams] = useSearchParams()

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading', data: null })
    fetch(`/api/u/${encodeURIComponent(handle)}/fleet`)
      .then(async (res) => {
        if (cancelled) return
        if (res.status === 404) return setState({ status: 'private', data: null })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await res.json()
        if (!cancelled) setState({ status: 'ok', data })
      })
      .catch((err) => {
        if (cancelled) return
        console.error('Shared fleet did not load', err)
        setState({ status: 'error', data: null })
      })
    return () => { cancelled = true }
  }, [handle, retry])

  const ships = useMemo(() => usableShips(state.data?.ships), [state.data])

  useEffect(() => {
    if (state.status === 'ok') document.title = `${state.data.handle}'s fleet · SC Bridge`
    else if (state.status === 'private') document.title = 'Private fleet · SC Bridge'
  }, [state])

  if (state.status === 'loading') return <LoadingState label="Loading the fleet" />
  if (state.status === 'error') {
    return <ErrorState title="Unable to load fleet" description="Check your connection and try again." onRetry={() => setRetry((n) => n + 1)} />
  }
  if (state.status === 'private') {
    return (
      <EmptyState
        title="This fleet is private"
        description={`Its owner hasn’t shared it, or no one has shared a fleet under the name “${handle}”.`}
        action={<LinkButton to="/register">Create an account to share your own</LinkButton>}
      />
    )
  }

  const view = readView(params, ships)
  const setView = (v) => setParams((prev) => {
    const next = new URLSearchParams(prev)
    next.set('view', v)
    return next
  }, { replace: true })

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${state.data.handle}'s fleet`}
        description={`${shipCount(ships.length)}, shared from SC Bridge. Prices and values are never shared.`}
      />
      {ships.length === 0 ? (
        <EmptyState title="No ships in this fleet yet" description="Ships show here once their owner adds them." />
      ) : (
        <>
          <Segmented label="Show the fleet as" options={VIEWS} value={view} onChange={setView} />
          {view === 'lineup' ? (
            <FleetLineup ships={ships} label="The fleet to scale" />
          ) : (
            <ul aria-label="Ships" className="space-y-3">
              {lineUpNumbers(ships.map((s) => ({ s, numbers: shipFacts(s) })), { where: 'Shared fleet', max: 5 })
                .map(({ s, numbers }) => <PublicShipRow key={s.id} ship={s} facts={numbers} />)}
            </ul>
          )}
        </>
      )}
      <p className="text-base text-ink-muted">
        Track your own ships, insurance and loadouts on SC Bridge.{' '}
        <Link to="/register" className={`rounded text-ink underline ${focusRing}`}>Sign up</Link> or{' '}
        <Link to="/login" className={`rounded text-ink underline ${focusRing}`}>sign in</Link>.
      </p>
    </div>
  )
}

// /u/:handle/fleet: a player's fleet as they shared it, without the app shell.
export default function PublicFleet() {
  const { handle } = useParams()
  return (
    <div className="min-h-screen bg-surface-page text-ink">
      <BrandBar />
      <main className="mx-auto max-w-7xl px-4 py-8">
        <Body handle={handle} />
      </main>
    </div>
  )
}
