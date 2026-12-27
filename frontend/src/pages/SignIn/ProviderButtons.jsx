import { signIn } from '../../lib/auth-client'
import { ssoProviders } from '../../lib/providers'
import Button from '../../ui/Button'
import { OFFLINE, authErrorText } from './authFacts'

// Sign in with Google, GitHub, Discord or Twitch. Each logo is drawn in the
// text colour (Gavin's call: no brand colours). On success the browser leaves
// for the provider and comes back to returnTo. Each button shows the
// provider's name; its full name ("Sign in with Google") is read out. busy
// disables every way in while one is running; onError gets a sentence.
export default function ProviderButtons({ returnTo = '/', busy, setBusy, onError, verb = 'Sign in' }) {
  const start = async ({ id, label }) => {
    onError(null)
    setBusy(true)
    try {
      const result = await signIn.social({ provider: id, callbackURL: returnTo })
      if (result?.error) {
        console.error(`${label} sign-in failed`, result.error)
        onError(authErrorText(result.error, `${label} sign-in didn’t start. Try again, or use another way to sign in.`))
        setBusy(false)
      }
    } catch (err) {
      console.error(`${label} sign-in failed`, err)
      onError(OFFLINE)
      setBusy(false)
    }
  }

  return (
    <div className="grid grid-cols-2 gap-3">
      {ssoProviders.map((provider) => (
        <Button key={provider.id} variant="secondary" disabled={busy} onClick={() => start(provider)} aria-label={`${verb} with ${provider.label}`}>
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d={provider.path} />
          </svg>
          {provider.label}
        </Button>
      ))}
    </div>
  )
}
