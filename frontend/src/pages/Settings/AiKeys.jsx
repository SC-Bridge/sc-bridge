import { useEffect, useState } from 'react'
import { setLLMConfig, testLLMConnection, useLLMConfig } from '../../hooks/useAPI'
import Segmented from '../../ui/Segmented'
import TextField from '../../ui/TextField'
import Button from '../../ui/Button'
import Checkbox from '../../ui/Checkbox'
import Dialog from '../../ui/Dialog'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { PROVIDERS, providerName } from './settingsFacts'
import Section from './Section'

// The AI providers section of /settings: a key per provider for AI analysis
// and fleet chat. Keys are stored encrypted; the page only ever sees a mask.
export default function AiKeys() {
  const { data, loading, error, refetch } = useLLMConfig()
  const [provider, setProvider] = useState('anthropic')
  const [key, setKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [confirmRemove, setConfirmRemove] = useState(false)

  useEffect(() => {
    if (error) console.error('Settings: AI keys did not load', error)
  }, [error])

  const name = providerName(provider)
  const company = PROVIDERS.find((p) => p.value === provider).company
  const saved = data?.providers?.[provider]
  const options = PROVIDERS.map((p) => ({ value: p.value, label: p.label }))

  function pick(next) {
    setProvider(next)
    setKey('')
    setShowKey(false)
    setResult(null)
  }

  async function run(action, done) {
    setBusy(true)
    setResult(null)
    try {
      const text = await action()
      setResult({ kind: 'ok', text: text || done })
    } catch (err) {
      console.error('Settings: AI key action failed', err)
      setResult({ kind: 'error', text: err.message || "That didn't work. Try again." })
    } finally {
      setBusy(false)
    }
  }

  const test = () => run(async () => {
    const r = await testLLMConnection(provider, key)
    const n = r.models?.length || 0
    return `The key works. ${name} offers ${n} ${n === 1 ? 'model' : 'models'} with it.`
  })
  const save = () => run(async () => {
    await setLLMConfig({ provider, api_key: key })
    setKey('')
    await refetch()
  }, `Your ${name} key is saved.`)
  const remove = () => run(async () => {
    await setLLMConfig({ provider, api_key: '' })
    await refetch()
  }, `Your ${name} key is removed.`)

  return (
    <Section
      id="settings-ai"
      title="AI providers"
      description="Add a key for one or more providers to use AI analysis and fleet chat. You choose the provider when you generate. Keys are stored encrypted."
    >
      {loading && !data && <LoadingState label="Loading your AI keys" />}
      {error && <ErrorState title="Your AI keys didn't load" description="Check your connection and try again." onRetry={refetch} />}
      {!error && data && (
        <div className="space-y-4">
          <Segmented label="Provider" options={options} value={provider} onChange={pick} />
          <ul aria-label="Saved keys" className="space-y-1 text-base text-ink-muted">
            {PROVIDERS.map((p) => (
              <li key={p.value}>{`${p.label}: ${data.providers?.[p.value]?.api_key_set ? 'key saved' : 'no key'}`}</li>
            ))}
          </ul>
          <div className="max-w-xl space-y-3 rounded-xl border border-line p-4">
            <p className="text-base text-ink">
              {saved?.api_key_set
                ? <>Your {company} key is saved (<span data-code className="font-mono">{saved.api_key_mask}</span>).</>
                : `No ${company} key saved.`}
            </p>
            <TextField
              label={saved?.api_key_set ? `New ${name} key, to replace it` : `${name} API key`}
              type={showKey ? 'text' : 'password'}
              value={key}
              onChange={setKey}
              autoComplete="off"
              spellCheck={false}
            />
            <Checkbox label="Show the key" checked={showKey} onChange={setShowKey} />
            <div className="flex flex-wrap gap-3">
              <Button onClick={save} disabled={!key || busy}>Save the key</Button>
              <Button variant="secondary" onClick={test} disabled={!key || busy}>Test the key</Button>
              {saved?.api_key_set && <Button variant="secondary" onClick={() => setConfirmRemove(true)} disabled={busy}>Remove the key</Button>}
            </div>
            {result && <p role={result.kind === 'error' ? 'alert' : 'status'} className="text-base text-ink">{result.text}</p>}
          </div>
        </div>
      )}
      <Dialog open={confirmRemove} onOpenChange={setConfirmRemove} sheetOnPhone title={`Remove your ${name} key?`} description={`AI analysis and fleet chat can’t use ${name} until you add a key again.`}>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={() => setConfirmRemove(false)}>Keep it</Button>
          <Button onClick={() => { setConfirmRemove(false); remove() }}>Remove the key</Button>
        </div>
      </Dialog>
    </Section>
  )
}
