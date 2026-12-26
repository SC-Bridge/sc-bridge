import PageHeader from '../../ui/PageHeader'
import LinkButton from '../../ui/LinkButton'

// Orgs signed out (/orgs and /orgs/:slug): what orgs do and a way to sign in,
// with no empty panels.

const WHAT_YOU_GET = [
  'Your org\u2019s combined fleet, drawn to scale or as a list',
  'What the fleet covers and the roles it lacks',
  'Who is in the org and their role',
  'The org\u2019s history, manifesto and charter from RSI',
  'You join an org on its own when your RSI profile lists it, or create one by proving you run it on RSI',
]

export default function OrgsSignedOut() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Orgs"
        description="See your Star Citizen org’s ships together, and what the fleet can do."
        actions={(
          <>
            <LinkButton to="/login" variant="primary">Sign in</LinkButton>
            <LinkButton to="/register">Create an account</LinkButton>
          </>
        )}
      />
      <section aria-labelledby="orgs-what-you-get" className="space-y-3">
        <h2 id="orgs-what-you-get" className="font-wide text-lg font-semibold text-ink">What you get</h2>
        <ul aria-label="What you get" className="max-w-prose list-disc space-y-2 pl-6 text-base text-ink-muted">
          {WHAT_YOU_GET.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </section>
    </div>
  )
}
