import React, { useState } from 'react'
import { stepsAsText } from '../../lib/hangarCleanup'
import Button from '../../ui/Button'
import { PANEL } from './ui'

/**
 * The plan as a numbered checklist: melts, credit check, purchases, follow-ups.
 * `owner` names the account when several plans are on screen, so each checkbox
 * and list has a distinct accessible name.
 */
export default function ProcessView({ plan, done, onToggleDone, undecidedMelts, owner }) {
  const [copied, setCopied] = useState('')
  const [text, setText] = useState(null)
  const doneSet = new Set(done)

  const copy = async () => {
    const t = stepsAsText(plan, done)
    setText(t)
    try {
      await navigator.clipboard.writeText(t)
      setCopied('Copied')
    } catch {
      setCopied('Select the text below to copy')
    }
    setTimeout(() => setCopied(''), 2000)
  }

  const name = owner ? `Step-by-step plan for ${owner}` : 'Step-by-step plan'
  if (!plan.actionable) {
    return (
      <section aria-label={name} className={`${PANEL} p-6`}>
        <p className="max-w-prose text-base text-ink-muted">
          Nothing planned yet. Choose decisions in the ledger (Melt, Melt and rebuy at IAE, Upgrade insurance…) or tick ships under Buy at IAE, then come back here.
        </p>
      </section>
    )
  }

  let n = 0
  return (
    <section className="space-y-6" aria-label={name}>
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto max-w-prose text-base text-ink-muted">
          {undecidedMelts > 0 && `${undecidedMelts} suggested melt${undecidedMelts > 1 ? 's have' : ' has'} no decision yet, so ${undecidedMelts > 1 ? 'they are' : 'it is'} not in this plan.`}
        </p>
        <Button variant="secondary" onClick={copy}>{copied || 'Copy as text'}</Button>
      </div>
      {plan.phases.map((ph) => (
        <div key={ph.key} className="space-y-3">
          <h3 className="font-wide text-lg font-semibold text-ink">{ph.title}</h3>
          {ph.intro && <p className="max-w-prose text-base text-ink-muted">{ph.intro}</p>}
          <ol className="space-y-2">
            {ph.steps.map((s) => {
              n++
              const isDone = doneSet.has(s.key)
              return (
                <li key={s.key} className={`${PANEL} grid grid-cols-[auto_auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 p-3`}>
                  <label className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
                    <input
                      type="checkbox"
                      className="h-5 w-5 cursor-pointer accent-accent"
                      checked={isDone}
                      onChange={() => onToggleDone(s.key)}
                      aria-label={`Mark step ${n} done${owner ? ` for ${owner}` : ''}`}
                    />
                  </label>
                  <span className="pt-2.5 text-right font-wide text-base font-semibold tabular-nums text-ink-muted">{n}</span>
                  <div className="min-w-0 space-y-1 pt-2">
                    <p className={`text-base font-semibold ${isDone ? 'text-ink-muted line-through' : 'text-ink'}`}>{s.title}</p>
                    {s.meta.map((m) => <p key={m} className="text-sm text-ink-muted">{m}</p>)}
                    {s.money.length > 0 && (
                      <p className="flex flex-wrap gap-x-4 text-sm tabular-nums text-ink">{s.money.map((m) => <span key={m}>{m}</span>)}</p>
                    )}
                    {s.warn.map((w) => <p key={w} className="text-sm font-semibold text-ink">Watch out: {w}</p>)}
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
      ))}
      {text != null && (
        <textarea
          readOnly
          value={text}
          aria-label="Plan as text"
          className="h-48 w-full rounded-lg border border-line bg-surface-card p-3 text-sm text-ink"
        />
      )}
    </section>
  )
}
