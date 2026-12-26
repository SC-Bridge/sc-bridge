import { useLocation } from 'react-router-dom'
import PageHeader from '../../ui/PageHeader'
import LinkButton from '../../ui/LinkButton'

// An op page signed out (/orgs/:slug/ops/:opId): what an op is and a way to
// sign in that comes back to this op, with no empty panels.

const WHAT_AN_OP_HOLDS = [
  'Who is on the run and the ships they bring',
  'What the crew made, logged as it comes in',
  'Each player’s share of the pay, and who has been paid',
  'A link to share so others can join',
]

export default function OpSignedOut() {
  const location = useLocation()
  return (
    <div className="space-y-8">
      <PageHeader
        title="Org op"
        description="An op is one run with your org: the crew, their ships, the take and the pay. Ops are for the org’s members."
        actions={(
          <>
            <LinkButton to="/login" state={{ from: location }} variant="primary">Sign in</LinkButton>
            <LinkButton to="/register">Create an account</LinkButton>
          </>
        )}
      />
      <section aria-labelledby="op-what" className="space-y-3">
        <h2 id="op-what" className="font-wide text-lg font-semibold text-ink">What an op holds</h2>
        <ul aria-label="What an op holds" className="max-w-prose list-disc space-y-2 pl-6 text-base text-ink-muted">
          {WHAT_AN_OP_HOLDS.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </section>
    </div>
  )
}
