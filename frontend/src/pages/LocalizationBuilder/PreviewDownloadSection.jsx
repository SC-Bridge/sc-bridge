import { useState } from 'react'
import { useLocalizationPreview } from '../../hooks/useAPI'
import KeyNumbers from '../../ui/KeyNumbers'
import Disclosure from '../../ui/Disclosure'
import Button from '../../ui/Button'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'

const FIRST = 100

const FOLDER = `StarCitizen/
└── LIVE/            (or PTU/ or EPTU/)
    ├── user.cfg
    └── data/
        └── Localization/
            └── english/
                └── global.ini   ← put the file here`

function ChangeList({ overrides }) {
  const [all, setAll] = useState(false)
  if (overrides.length === 0) {
    return <EmptyState title="None of your own changes yet" description="Switch on a ship order, item labels or an enhancement to see them here." />
  }
  const shown = all ? overrides : overrides.slice(0, FIRST)
  return (
    <div className="space-y-3">
      <ul aria-label="Your changes" className="space-y-2">
        {shown.map((o, i) => (
          <li key={`${o.key}-${i}`} className="rounded-lg border border-line px-3 py-2">
            <code data-code className="break-all font-mono text-sm text-ink-muted">{o.key}</code>
            <p className="break-words text-base text-ink">{o.value}</p>
            {o.original && <p className="break-words text-base text-ink-muted">Was: {o.original}</p>}
          </li>
        ))}
      </ul>
      {!all && overrides.length > FIRST && (
        <Button variant="secondary" onClick={() => setAll(true)}>
          Show all {overrides.length.toLocaleString('en-GB')} changes
        </Button>
      )}
    </div>
  )
}

// What the file will change, and how to put it in the game.
export default function PreviewDownloadSection({ accountsQuery = '' }) {
  const { data: preview, loading, error, refetch } = useLocalizationPreview(accountsQuery)

  let numbers
  if (loading && !preview) numbers = <LoadingState label="Counting your changes" />
  else if (error) numbers = <ErrorState title="The preview didn’t load" onRetry={() => refetch?.()} />
  else if (preview) {
    numbers = (
      <>
        <KeyNumbers
          items={[
            { label: 'Changes in total', value: (preview.totalCount ?? 0).toLocaleString('en-GB') },
            { label: 'Your own', value: (preview.personalCount ?? 0).toLocaleString('en-GB') },
            { label: 'From community packs', value: (preview.packOverrideCount ?? 0).toLocaleString('en-GB') },
          ]}
        />
        <Disclosure summary="See your own changes" detail="Ship order, labels and enhancements">
          <ChangeList overrides={preview.overrides || []} />
        </Disclosure>
      </>
    )
  }

  return (
    <section aria-labelledby="loc-preview" className="space-y-4">
      <div className="max-w-prose">
        <h2 id="loc-preview" className="font-wide text-lg font-semibold text-ink">Preview and install</h2>
        <p className="mt-1 text-base text-ink-muted">What your file changes in the game, from your last save.</p>
      </div>
      {numbers}

      <div className="space-y-3 rounded-xl border border-line bg-surface-card p-4">
        <h3 className="text-base font-semibold text-ink">How to install it</h3>
        <p className="text-base text-ink-muted">Put the downloaded global.ini in your Star Citizen folder:</p>
        <pre data-code className="overflow-x-auto rounded-lg bg-surface-raised p-3 font-mono text-sm text-ink">{FOLDER}</pre>
        <p className="text-base text-ink-muted">If there’s no user.cfg, make one with this line:</p>
        <pre data-code className="overflow-x-auto rounded-lg bg-surface-raised p-3 font-mono text-sm text-ink">g_language = english</pre>
        <p className="text-base text-ink">Game updates replace global.ini: download it again after each patch.</p>
      </div>
    </section>
  )
}
