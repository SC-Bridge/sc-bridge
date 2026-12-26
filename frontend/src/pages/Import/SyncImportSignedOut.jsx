import LinkButton from '../../ui/LinkButton'
import PageHeader from '../../ui/PageHeader'
import { ExtensionLinks } from './ExtensionSection'

const WHAT_YOU_GET = [
  'Your RSI hangar in SC Bridge: ships, pledges, buy-backs, upgrades and the names you gave your ships, synced with the SC Bridge Sync extension.',
  'When you last synced, so you know how current your fleet, insurance and melt values are.',
  'Backups of your Star Citizen characters (.chf files) you can download on any computer.',
  'An import for a HangarXplor export, if you used it before.',
]

// /sync-import for a signed-out player: what the page does, then sign in.
export default function SyncImportSignedOut() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Sync and import"
        description="Sign in to bring your RSI hangar into SC Bridge and keep backups of your characters."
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
      <div className="space-y-3">
        <h2 className="font-wide text-lg font-semibold text-ink">Get the extension</h2>
        <ExtensionLinks />
      </div>
    </div>
  )
}
