import { useState, useEffect, useRef } from 'react'
import { RefreshCw } from 'lucide-react'
import { useLLMConfig, generateAIAnalysis, useLatestAIAnalysis, setLLMConfig, useLLMModels, useStatus, useRsiAccounts } from '../hooks/useAPI'
import usePrivacyMode from '../hooks/usePrivacyMode'
import useTimezone from '../hooks/useTimezone'
import useAccountFilter from '../hooks/useAccountFilter'
import { resolveActiveModel } from '../lib/llmModels'
import { analysingLabel, analysisAccountsValue } from '../lib/accounts'
import AccountFilter from '../components/AccountFilter'
import Segmented from '../ui/Segmented'
import Select from '../ui/Select'
import IconButton from '../ui/IconButton'
import Button from '../ui/Button'
import TextArea from '../ui/TextArea'
import Markdown from '../ui/Markdown'
import EmptyState from '../ui/EmptyState'
import LoadingState from '../ui/LoadingState'
import LinkButton from '../ui/LinkButton'
import FleetChat from './FleetChat'
import { providerName, analysisFacts } from './Insights/insightsFacts'

// The AI analysis tab of Insights (/analysis, UX overhaul plan 45): pick a
// provider and model, write anything the AI should know, and generate a
// written analysis of the fleet; or chat about the fleet. The latest analysis
// shows under the form. Keys are added in Settings.

const CONTEXT_MAX = 1000

export default function Analysis() {
  const { timezone } = useTimezone()
  const { data: llmConfig, loading: configLoading, refetch: refetchConfig } = useLLMConfig()
  const { data: status } = useStatus()
  const multiAccount = !!status?.features?.multiAccount
  const { data: rsiAccountsData } = useRsiAccounts({ skip: !multiAccount })
  const rsiAccounts = rsiAccountsData?.accounts
  const accountFilter = useAccountFilter(multiAccount ? rsiAccounts : undefined)
  const { data: latestAnalysis, loading: analysisLoading } = useLatestAIAnalysis()
  const [aiInsights, setAIInsights] = useState(null)
  const [aiMeta, setAIMeta] = useState(null)
  const [generating, setGenerating] = useState(false)
  const [aiError, setAIError] = useState(null)
  const [selectedProvider, setSelectedProvider] = useState(null)
  const [selectedModel, setSelectedModel] = useState(null)
  const [mode, setMode] = useState('analysis')
  const [context, setContext] = useState('')
  const { models: liveModels, loading: modelsLoading, error: modelsError, refresh: refreshModels } = useLLMModels(selectedProvider)
  const { privacyMode } = usePrivacyMode()
  const resultsRef = useRef(null)
  const generatingRef = useRef(false)

  // The latest saved analysis shows until a new one is generated.
  useEffect(() => {
    if (latestAnalysis?.analysis) {
      setAIInsights(latestAnalysis.analysis)
      setAIMeta({
        created_at: latestAnalysis.created_at,
        provider: latestAnalysis.provider,
        model: latestAnalysis.model,
        vehicle_count: latestAnalysis.vehicle_count,
        accounts: latestAnalysis.accounts,
      })
    }
  }, [latestAnalysis])

  // Start on the first provider with a key, and its saved model.
  useEffect(() => {
    if (llmConfig && !selectedProvider) {
      const configured = Object.entries(llmConfig.providers || {}).filter(([, v]) => v.api_key_set)
      if (configured.length > 0) {
        const [prov, conf] = configured[0]
        setSelectedProvider(prov)
        setSelectedModel(conf.model || null)
      }
    }
  }, [llmConfig, selectedProvider])

  const configuredProviders = llmConfig?.providers
    ? Object.entries(llmConfig.providers).filter(([, v]) => v.api_key_set).map(([p]) => p)
    : []

  const handleProviderChange = (provider) => {
    setSelectedProvider(provider)
    setSelectedModel(llmConfig?.providers?.[provider]?.model || null)
  }

  // The model choice is saved to settings, so it is the default next time.
  const handleModelChange = async (model) => {
    setSelectedModel(model)
    if (!selectedProvider) return
    try {
      await setLLMConfig({ provider: selectedProvider, model })
      refetchConfig()
    } catch (err) {
      console.warn('[insights] model choice not saved', err)
    }
  }

  const handleGenerate = async () => {
    if (generatingRef.current) return
    generatingRef.current = true
    setGenerating(true)
    setAIError(null)
    try {
      const result = await generateAIAnalysis({
        provider: selectedProvider,
        model: activeModel,
        context: context.trim() || undefined,
        accounts: analysisAccountsValue(accountFilter),
      })
      setAIInsights(result.analysis)
      setAIMeta({
        created_at: new Date().toISOString(),
        provider: selectedProvider,
        model: result.model || activeModel,
        vehicle_count: result.vehicle_count,
        accounts: result.accounts,
      })
      setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300)
    } catch (err) {
      setAIError(err.message || 'The analysis could not be generated.')
    } finally {
      generatingRef.current = false
      setGenerating(false)
    }
  }

  const models = liveModels || []
  const activeModel = resolveActiveModel(models, selectedModel)

  if (configLoading || analysisLoading) return <LoadingState label="Loading AI analysis" />

  if (configuredProviders.length === 0) {
    return (
      <EmptyState
        title="Add an AI key to analyse your fleet"
        description="AI analysis uses your own key from Claude, ChatGPT or Gemini. Add one in Settings, then come back here to get a written review of your fleet or chat about it."
        action={<LinkButton to="/settings" variant="primary">Add a key in Settings</LinkButton>}
      />
    )
  }

  return (
    <div className="space-y-8">
      <section aria-label="Ask the AI" className="space-y-6 rounded-2xl border border-line bg-surface-card p-6">
        <div className="flex flex-wrap items-end gap-4">
          <Segmented
            label="What to do"
            options={[{ value: 'analysis', label: 'Analysis' }, { value: 'chat', label: 'Chat about my fleet' }]}
            value={mode}
            onChange={setMode}
          />
          {configuredProviders.length > 1 && (
            <Segmented
              label="AI provider"
              options={configuredProviders.map((p) => ({ value: p, label: providerName(p) }))}
              value={selectedProvider}
              onChange={handleProviderChange}
            />
          )}
          <div className="flex items-end gap-1">
            <Select
              label={configuredProviders.length > 1 ? 'Model' : `${providerName(selectedProvider)} model`}
              value={activeModel || ''}
              onChange={handleModelChange}
              disabled={modelsLoading || models.length === 0}
              options={models.length > 0
                ? models.map((m) => ({ value: m.id, label: m.name || m.id }))
                : [{ value: '', label: modelsLoading ? 'Loading models' : 'No models found' }]}
              className="min-w-48"
            />
            <IconButton label="Check for new models" icon={RefreshCw} onClick={refreshModels} disabled={modelsLoading} />
          </div>
        </div>
        {modelsError && <p className="text-sm text-ink-muted">{`The model list didn't load: ${modelsError}`}</p>}

        {mode === 'analysis' && (
          <div className="space-y-4">
            <AccountFilter accounts={rsiAccounts} filter={accountFilter} />
            <TextArea
              label="Anything the AI should know (optional)"
              value={context}
              onChange={(v) => setContext(v.slice(0, CONTEXT_MAX))}
              maxLength={CONTEXT_MAX}
              placeholder="For example: I mostly play solo, I like cargo hauling and mining, and my budget is about $300."
            />
            <Button onClick={handleGenerate} disabled={generating || !activeModel}>
              {generating ? 'Generating analysis…' : 'Generate analysis'}
            </Button>
            {generating && <p role="status" className="text-sm text-ink-muted">This can take a minute while the AI reads your fleet.</p>}
            {aiError && (
              <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-line p-4">
                <p className="flex-1 text-base text-ink">{`The analysis wasn't generated: ${aiError}`}</p>
                <Button variant="secondary" onClick={() => setAIError(null)}>Dismiss</Button>
              </div>
            )}
          </div>
        )}
      </section>

      {mode === 'chat' && (
        <FleetChat provider={selectedProvider} model={activeModel} accounts={rsiAccounts} accountFilter={accountFilter} />
      )}

      {mode === 'analysis' && aiInsights && (
        <section ref={resultsRef} aria-labelledby="latest-analysis" className="space-y-3">
          <h2 id="latest-analysis" className="font-wide text-lg font-semibold text-ink">Latest analysis</h2>
          {aiMeta && <p className="text-sm text-ink-muted">{analysisFacts(aiMeta, timezone)}</p>}
          {accountFilter.active && aiMeta && <p className="text-sm text-ink-muted">{analysingLabel(aiMeta.accounts)}</p>}
          {privacyMode
            ? <p className="text-base text-ink-muted">The analysis is hidden while privacy mode is on.</p>
            : <Markdown className="rounded-2xl border border-line bg-surface-card p-6">{aiInsights}</Markdown>}
        </section>
      )}
    </div>
  )
}
