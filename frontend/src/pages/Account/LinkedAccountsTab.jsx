import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { signIn } from '../../lib/auth-client'
import { getProvider } from '../../lib/providers'
import Section from '../Settings/Section'
import Button from '../../ui/Button'
import Dialog from '../../ui/Dialog'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { Message, ok, failed } from './accountParts'
import { unlinkProvider } from './accountApi'
import { signInMethods, linkableProviders, providerLabel } from './accountFacts'

function ProviderIcon({ id }) {
  const provider = getProvider(id)
  if (!provider) return <KeyRound className="h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
  return (
    <svg className="h-5 w-5 shrink-0 text-ink-muted" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d={provider.path} />
    </svg>
  )
}

// providers: { data: { providers, availableProviders }, error, reload }
export default function LinkedAccountsTab({ providers, onOpenTab }) {
  const [unlinking, setUnlinking] = useState(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  if (providers.error) return <ErrorState title="Your sign-in methods didn’t load" description={providers.error.message} onRetry={providers.reload} />
  if (!providers.data) return <LoadingState label="Loading your sign-in methods" />

  const linked = providers.data.providers || []
  const methods = signInMethods(linked)
  const linkable = linkableProviders(linked, providers.data.availableProviders || [])

  const unlink = async () => {
    const id = unlinking
    setBusy(true)
    setResult(null)
    try {
      await unlinkProvider(id)
      setUnlinking(null)
      setResult(ok(`${providerLabel(id)} is unlinked.`))
      await providers.reload()
    } catch (err) {
      setUnlinking(null)
      setResult(failed(err, 'That sign-in method wasn’t unlinked.'))
    } finally {
      setBusy(false)
    }
  }

  const link = async (id) => {
    setResult(null)
    try {
      await signIn.social({ provider: id, callbackURL: '/account?tab=linked' })
    } catch (err) {
      setResult(failed(err, `${providerLabel(id)} wasn’t linked.`))
    }
  }

  return (
    <div className="space-y-6">
      <Section id="linked-methods" title="How you sign in" description="Any of these signs you in to this account.">
        <ul className="divide-y divide-line rounded-lg border border-line">
          {methods.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <span className="flex items-center gap-3 text-base text-ink">
                <ProviderIcon id={m.id} />
                {m.label}
              </span>
              {m.isPassword && <Button variant="quiet" onClick={() => onOpenTab('password')}>Change it on the Password tab</Button>}
              {!m.isPassword && m.canUnlink && <Button variant="secondary" onClick={() => setUnlinking(m.id)}>Unlink {m.label}</Button>}
              {!m.isPassword && !m.canUnlink && <span className="text-base text-ink-muted">Your only way to sign in, so it stays</span>}
            </li>
          ))}
        </ul>
        <Message result={result} />
      </Section>

      {linkable.length > 0 && (
        <Section id="linked-add" title="Link another way to sign in" description="You’ll sign in with that service once, then come back here.">
          <div className="flex flex-wrap gap-2">
            {linkable.map((p) => (
              <Button key={p.id} variant="secondary" onClick={() => link(p.id)}>
                <ProviderIcon id={p.id} />
                Link {p.label}
              </Button>
            ))}
          </div>
        </Section>
      )}

      <Dialog
        open={!!unlinking}
        onOpenChange={(o) => { if (!o) setUnlinking(null) }}
        title={unlinking ? `Unlink ${providerLabel(unlinking)}?` : ''}
        sheetOnPhone
      >
        {unlinking && (
          <div className="space-y-4">
            <p className="text-base text-ink">
              You won’t be able to sign in with {providerLabel(unlinking)} any more. You can link it again later.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setUnlinking(null)}>Keep it</Button>
              <Button disabled={busy} onClick={unlink}>Unlink {providerLabel(unlinking)}</Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  )
}
