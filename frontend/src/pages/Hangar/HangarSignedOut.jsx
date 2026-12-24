import LinkButton from '../../ui/LinkButton'
import PageHeader from '../../ui/PageHeader'

const WHAT_YOU_GET = [
  'Every pledge in your RSI hangar, opening to show the ships, paints, gear and insurance inside it.',
  'What each pledge cost, and what it would melt for, with a warning when melting it gives up a ship.',
  'Every item on its own, with search and filters by kind and maker.',
  'Items from all your RSI accounts, marked with the account that owns them.',
]

// /hangar for a signed-out player: what the page does, then sign in.
export default function HangarSignedOut() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Hangar"
        description="Sign in and sync your RSI hangar to see every pledge and what is in it."
        actions={(
          <>
            <LinkButton to="/login" variant="primary">Sign in</LinkButton>
            <LinkButton to="/register">Create an account</LinkButton>
          </>
        )}
      />
      <section aria-labelledby="hangar-what-you-get" className="space-y-3">
        <h2 id="hangar-what-you-get" className="font-wide text-lg font-semibold text-ink">What you get</h2>
        <ul aria-label="What you get" className="max-w-prose list-disc space-y-2 pl-6 text-base text-ink-muted">
          {WHAT_YOU_GET.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </section>
    </div>
  )
}
