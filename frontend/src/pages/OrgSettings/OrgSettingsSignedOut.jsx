import PageHeader from '../../ui/PageHeader'
import LinkButton from '../../ui/LinkButton'

// Org settings signed out (/orgs/:slug/settings): what the page is for and a
// way to sign in, with no empty panels.

const WHAT_YOU_CAN_DO = [
  'Write the description members see at the top of the org page',
  'Add the org’s website, Discord, Twitch and YouTube links',
  'Bring in the org’s name, logo and charter from its RSI page (owner)',
  'Delete the org (owner)',
]

export default function OrgSettingsSignedOut() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Org settings"
        description="Where an org’s owner and admins change what members see on the org page."
        actions={(
          <>
            <LinkButton to="/login" variant="primary">Sign in</LinkButton>
            <LinkButton to="/register">Create an account</LinkButton>
          </>
        )}
      />
      <section aria-labelledby="org-settings-what" className="space-y-3">
        <h2 id="org-settings-what" className="font-wide text-lg font-semibold text-ink">What you can do here</h2>
        <ul aria-label="What you can do here" className="max-w-prose list-disc space-y-2 pl-6 text-base text-ink-muted">
          {WHAT_YOU_CAN_DO.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </section>
    </div>
  )
}
