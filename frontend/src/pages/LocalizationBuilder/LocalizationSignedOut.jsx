import LinkButton from '../../ui/LinkButton'
import PageHeader from '../../ui/PageHeader'

const WHAT_YOU_GET = [
  'Your ships listed at the in-game ASOP terminal in the order you choose, with the names you gave them.',
  'Labels on item names, such as maker, size and grade on ship components and weapons.',
  'Enhancements built from SC Bridge’s data: contraband warnings, shorter material names, blueprint pools and contract reputation.',
  'Community packs, and your own changes to any line of the game’s text.',
  'One global.ini to download and drop into your Star Citizen folder.',
]

// /localization for a signed-out player: what the page does, then sign in.
export default function LocalizationSignedOut() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Localization builder"
        description="Sign in to build your own global.ini: the file Star Citizen reads its text from."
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
