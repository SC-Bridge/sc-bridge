import { useLocation } from 'react-router-dom'
import PageHeader from '../../ui/PageHeader'
import LinkButton from '../../ui/LinkButton'

const WHAT_IS_HERE = [
  'Your name, email and picture',
  'Your RSI profile, verified so your fleet and orgs follow you',
  'The ways you sign in: password, Discord, Google, GitHub or Twitch',
  'Two-factor sign-in, passkeys and the devices signed in',
  'A copy of your data, and deleting your account',
]

export default function AccountSignedOut() {
  const location = useLocation()
  return (
    <div className="space-y-8">
      <PageHeader
        title="Account"
        description="Your account holds who you are on SC Bridge and how you sign in."
        actions={(
          <>
            <LinkButton to="/login" state={{ from: location }} variant="primary">Sign in</LinkButton>
            <LinkButton to="/register">Create an account</LinkButton>
          </>
        )}
      />
      <section aria-labelledby="account-what" className="space-y-3">
        <h2 id="account-what" className="font-wide text-lg font-semibold text-ink">What your account holds</h2>
        <ul aria-label="What your account holds" className="max-w-prose list-disc space-y-2 pl-6 text-base text-ink-muted">
          {WHAT_IS_HERE.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </section>
    </div>
  )
}
