// What the three mining detail pages share (UX overhaul plan 36): the mining
// data's loading and error states, a section with its heading, a missing-
// object state and the inline link style.
import { useMining } from '../../hooks/useAPI'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import LinkButton from '../../ui/LinkButton'
import { focusRing } from '../../ui/focusRing'

export const link = `rounded text-accent underline-offset-4 hover:underline ${focusRing}`

export function Section({ id, title, children }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="font-wide text-xl font-semibold text-ink">{title}</h2>
      {children}
    </section>
  )
}

// Renders children(data) once the mining data is in; shape picks the
// loading outline (an equipment page has a picture).
export function WithMining({ shape = 'detail', children }) {
  const { data, loading, error, refetch } = useMining()
  if (error) {
    console.error('[mining] failed to load', error)
    return <ErrorState title="The mining guide didn't load" description="Try again in a moment." onRetry={refetch} />
  }
  if (loading || !data) return <LoadingState shape={shape} label="Loading mining data" />
  return children(data)
}

export function NotFound({ what, to, all }) {
  return (
    <EmptyState
      title={`No such ${what}`}
      description={`The address doesn't match ${what === 'equipment' ? 'any equipment' : `a ${what}`} in the game data.`}
      action={<LinkButton to={to}>{all}</LinkButton>}
    />
  )
}
