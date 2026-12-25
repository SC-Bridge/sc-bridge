import LinkButton from '../../ui/LinkButton'
import PageHeader from '../../ui/PageHeader'

const WHAT_YOU_GET = [
  'A suggestion for every pledge in your RSI hangar: keep, melt, upgrade the insurance or review it later.',
  'Your store credit after the plan, kept on screen while you decide, with a warning when a card is needed.',
  'Ship insurance at a glance, the cheap LTI hulls worth keeping as CCU bases, and duplicates you could melt.',
  'An IAE buy list priced from the RSI store, and the whole plan as numbered steps to work through in RSI.',
]

// /hangar-cleanup for a signed-out player: what the page does, then sign in.
export default function HangarCleanupSignedOut() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Hangar cleanup"
        description="Sign in and sync your RSI hangar to plan what to melt, what to keep and what to buy at IAE."
        actions={(
          <>
            <LinkButton to="/login" variant="primary">Sign in</LinkButton>
            <LinkButton to="/register">Create an account</LinkButton>
          </>
        )}
      />
      <section aria-labelledby="hc-what-you-get" className="space-y-3">
        <h2 id="hc-what-you-get" className="font-wide text-lg font-semibold text-ink">What you get</h2>
        <ul aria-label="What you get" className="max-w-prose list-disc space-y-2 pl-6 text-base text-ink-muted">
          {WHAT_YOU_GET.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </section>
    </div>
  )
}
