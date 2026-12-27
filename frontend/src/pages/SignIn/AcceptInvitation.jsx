import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { authClient, useSession } from '../../lib/auth-client'
import LinkButton from '../../ui/LinkButton'
import ErrorState from '../../ui/ErrorState'
import AuthLayout, { Notice, failed, ok } from './AuthLayout'
import { authErrorText } from './authFacts'

// /accept-invitation?id=… from an org invitation email. Signed in, it accepts
// at once and opens the org after 2 s; signed out, Sign in comes back here.
export default function AcceptInvitation() {
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { data: session, isPending } = useSession()
  const invitationId = params.get('id')
  const signedIn = Boolean(session?.user)

  const [state, setState] = useState({ status: 'working' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (isPending || !invitationId || !signedIn) return undefined
    let cancelled = false
    setState({ status: 'working' })
    authClient.organization.acceptInvitation({ invitationId })
      .then((result) => {
        if (cancelled) return
        if (result.error) {
          console.error('Invitation was not accepted', result.error)
          setState({ status: 'refused', text: authErrorText(result.error, 'The invitation wasn’t accepted. Ask the org to send a new one.') })
          return
        }
        const slug = result.data?.organization?.slug || null
        setState({ status: 'accepted', slug })
      })
      .catch((err) => {
        if (cancelled) return
        console.error('Invitation was not accepted', err)
        setState({ status: 'offline' })
      })
    return () => { cancelled = true }
  }, [isPending, invitationId, signedIn, attempt])

  const slug = state.status === 'accepted' ? state.slug : null
  useEffect(() => {
    if (!slug) return undefined
    const timer = setTimeout(() => navigate(`/orgs/${slug}`), 2000)
    return () => clearTimeout(timer)
  }, [slug, navigate])

  if (!invitationId) {
    return (
      <AuthLayout title="Org invitation">
        <Notice result={failed('This link is missing its invitation. Open the link from the invitation email again.')} />
        <LinkButton to="/" className="w-full">Go to My hangar</LinkButton>
      </AuthLayout>
    )
  }

  if (!isPending && !signedIn) {
    return (
      <AuthLayout title="Org invitation" description="Sign in to accept this invitation. You’ll come back here after.">
        <div className="flex flex-col gap-3 sm:flex-row">
          <LinkButton to="/login" state={{ from: location }} variant="primary" className="flex-1">Sign in</LinkButton>
          <LinkButton to="/register" state={{ from: location }} className="flex-1">Create an account</LinkButton>
        </div>
      </AuthLayout>
    )
  }

  if (state.status === 'offline') {
    return (
      <AuthLayout title="Org invitation">
        <ErrorState title="The invitation wasn’t accepted" description="SC Bridge didn’t answer. Check your connection and try again." onRetry={() => setAttempt((n) => n + 1)} />
      </AuthLayout>
    )
  }

  if (state.status === 'refused') {
    return (
      <AuthLayout title="Org invitation">
        <Notice result={failed(state.text)} />
        <LinkButton to="/" className="w-full">Go to My hangar</LinkButton>
      </AuthLayout>
    )
  }

  if (state.status === 'accepted') {
    return (
      <AuthLayout title="You’ve joined the org">
        <Notice result={ok(slug ? 'Invitation accepted. Opening the org…' : 'Invitation accepted.')} />
        <LinkButton to={slug ? `/orgs/${slug}` : '/orgs'} variant="primary" className="w-full">
          {slug ? 'Open the org' : 'See your orgs'}
        </LinkButton>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Org invitation">
      <p role="status" className="text-base text-ink-muted">Accepting the invitation…</p>
    </AuthLayout>
  )
}
