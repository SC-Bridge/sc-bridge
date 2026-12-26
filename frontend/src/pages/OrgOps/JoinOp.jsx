import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { joinOpByCode, usePublicOp } from '../../hooks/useAPI'
import { useSession } from '../../lib/auth-client'
import PageHeader from '../../ui/PageHeader'
import Button from '../../ui/Button'
import LinkButton from '../../ui/LinkButton'
import Tag from '../../ui/Tag'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { isOpen, statusWord, when } from './opFacts'

// /join/:code (UX overhaul plan 51): an op shared by link. North star: a
// player joins an op from a link in one step. Signed out, it shows the op and
// a Sign in that comes back here after (Gavin's call).

const GONE = 'Ask whoever shared it for a new link. A link works for 24 hours, and a new one replaces the old.'

export default function JoinOp() {
  const { code } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { data: session, isPending } = useSession()
  const { data, loading, error, errorStatus, refetch } = usePublicOp(code)
  const [joining, setJoining] = useState(false)
  const [joinError, setJoinError] = useState('')

  useEffect(() => {
    if (error && errorStatus !== 404 && errorStatus !== 410) console.error('Join page: the op did not load', error)
  }, [error, errorStatus])

  async function join() {
    setJoining(true)
    setJoinError('')
    try {
      const d = await joinOpByCode(code)
      navigate(`/orgs/${d.org_slug}/ops/${d.op_id}`)
    } catch (err) {
      console.error('Join page: joining failed', err)
      setJoinError(err.message ? `You weren't added: ${err.message}` : "You weren't added. Try again.")
      setJoining(false)
    }
  }

  if (isPending || (loading && !data)) return <LoadingState label="Loading the op" />
  if (errorStatus === 404) return <EmptyState title="This link doesn't work" description={GONE} />
  if (errorStatus === 410) return <EmptyState title="This link has run out" description={GONE} />
  if (error) return <ErrorState title="The op didn't load" description="Check your connection and try again." onRetry={refetch} />
  const op = data?.op
  if (!op) return null

  const signedIn = !!session?.user
  const open = isOpen(op.status)
  const until = when(op.join_code_expires_at)
  const crew = Number(op.participant_count) || 0

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <PageHeader title={op.name} description={`An op shared by ${op.org_name}.`} />
      <div className="space-y-4 rounded-2xl border border-line bg-surface-card p-5">
        <div className="flex items-center gap-3">
          {op.org_logo && <img src={op.org_logo} alt="" className="size-12 rounded-lg border border-line object-cover" />}
          <div className="min-w-0">
            <p className="text-base text-ink">{op.op_type_label}</p>
            <p className="text-sm text-ink-muted">{`${crew.toLocaleString('en-US')} ${crew === 1 ? 'player' : 'players'} on it so far`}</p>
          </div>
          <Tag strong className="ml-auto">{statusWord(op.status)}</Tag>
        </div>
        {op.description && <p className="whitespace-pre-line text-base text-ink">{op.description}</p>}
        {open
          ? <p className="text-sm text-ink-muted">Joining adds you to the op and makes you a member of {op.org_name} on SC Bridge.{until ? ` This link works until ${until}.` : ''}</p>
          : <p className="text-base text-ink">This op is {statusWord(op.status).toLowerCase()} and isn't taking crew.</p>}
        {joinError && <p role="alert" className="rounded-lg border border-line px-3 py-2 text-base text-ink">{joinError}</p>}
        {open && signedIn && (
          <Button onClick={join} disabled={joining} className="w-full">{joining ? 'Joining…' : 'Join the op'}</Button>
        )}
        {open && !signedIn && (
          <div className="space-y-3">
            <p className="text-base text-ink">Sign in to join. You'll come back here after.</p>
            <div className="flex flex-wrap gap-3">
              <LinkButton to="/login" state={{ from: location }} variant="primary">Sign in</LinkButton>
              <LinkButton to="/register">Create an account</LinkButton>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
