import { useLocation } from 'react-router-dom'
import PageHeader from '../../ui/PageHeader'
import LinkButton from '../../ui/LinkButton'

// /settings signed out: what Settings holds and a way to sign in that comes
// back here, with no empty panels (Gavin's call: no settings without an account).

const WHAT_YOU_CAN_SET = [
  'A typeface for the whole site, including ones made for dyslexia',
  'Hide dollar values, or show them cut down, while you stream',
  'The time zone dates and times show in',
  'Keys for Claude, ChatGPT or Gemini to use AI analysis of your fleet',
]

export default function SettingsSignedOut() {
  const location = useLocation()
  return (
    <div className="space-y-8">
      <PageHeader
        title="Settings"
        description="Your settings follow your account to every browser you sign in on."
        actions={(
          <>
            <LinkButton to="/login" state={{ from: location }} variant="primary">Sign in</LinkButton>
            <LinkButton to="/register">Create an account</LinkButton>
          </>
        )}
      />
      <section aria-labelledby="settings-what" className="space-y-3">
        <h2 id="settings-what" className="font-wide text-lg font-semibold text-ink">What you can set</h2>
        <ul aria-label="What you can set" className="max-w-prose list-disc space-y-2 pl-6 text-base text-ink-muted">
          {WHAT_YOU_CAN_SET.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </section>
    </div>
  )
}
