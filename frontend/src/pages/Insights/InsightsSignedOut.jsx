import PageHeader from '../../ui/PageHeader'
import LinkButton from '../../ui/LinkButton'

// Insights signed out (/insights, /analysis, /analysis/history): what the page
// does and a way to sign in, with no empty panels.

const WHAT_YOU_GET = [
  'Your fleet by size and role, and which ships fill each role',
  'Roles your fleet lacks, with ships that do them',
  'Ships that do the same job, worth a look before you melt one',
  'How your fleet is insured',
  'A written AI analysis of your fleet, and a chat about it, using your own Claude, ChatGPT or Gemini key',
]

export default function InsightsSignedOut() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Insights"
        description="Sync your RSI hangar and see what your fleet covers, what it lacks and how it is insured."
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
