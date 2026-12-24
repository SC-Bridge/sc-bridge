import LinkButton from '../../ui/LinkButton'
import PageHeader from '../../ui/PageHeader'

const WHAT_YOU_GET = [
  'Every ship you own, with its value, insurance and pack, in a list you can sort and filter.',
  'Your whole fleet side by side at true size, from the smallest snub to your biggest ship.',
  'Loaners your concept ships give you, and ships you bought in game, in the same list.',
  'Tags to group your ships, and which ships your org can see.',
]

// /fleet for a signed-out player: what the page does, then sign in.
export default function FleetSignedOut() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Fleet"
        description="Sign in and sync your RSI hangar to see every ship you own."
        actions={(
          <>
            <LinkButton to="/login" variant="primary">Sign in</LinkButton>
            <LinkButton to="/register">Create an account</LinkButton>
          </>
        )}
      />
      <section aria-labelledby="fleet-what-you-get" className="space-y-3">
        <h2 id="fleet-what-you-get" className="font-wide text-lg font-semibold text-ink">What you get</h2>
        <ul aria-label="What you get" className="max-w-prose list-disc space-y-2 pl-6 text-base text-ink-muted">
          {WHAT_YOU_GET.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </section>
    </div>
  )
}
