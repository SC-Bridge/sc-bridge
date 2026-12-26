import LinkButton from '../../ui/LinkButton'
import PageHeader from '../../ui/PageHeader'

const WHAT_YOU_GET = [
  'Every ship you own, grouped by its insurance: lifetime, limited (shortest cover first) and not known.',
  'Each ship’s pledge, what it cost and when you pledged it, with warbond pledges marked.',
  'Search and filters by insurance and warbond, and ships from all your RSI accounts marked with their account.',
]

// /insurance for a signed-out player: what the page does, then sign in.
export default function InsuranceSignedOut() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Insurance"
        description="Sign in and sync your RSI hangar to see the insurance on every ship you own."
        actions={(
          <>
            <LinkButton to="/login" variant="primary">Sign in</LinkButton>
            <LinkButton to="/register">Create an account</LinkButton>
          </>
        )}
      />
      <div className="space-y-3">
        <h2 className="font-wide text-lg font-semibold text-ink">What you get</h2>
        <ul aria-label="What you get" className="max-w-prose list-disc space-y-2 pl-6 text-base text-ink-muted">
          {WHAT_YOU_GET.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </div>
    </div>
  )
}
