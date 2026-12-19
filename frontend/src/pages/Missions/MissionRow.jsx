// One mission or contract in the list (UX overhaul plan 31): a row that opens
// in place. Closed it shows the title, faction, type and pay; open, the
// briefing, the facts, any CrimeStat warning, what to deliver, the missions
// that come before it and the reputations it changes, each a link.
import { Link } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import Disclosure from '../../ui/Disclosure'
import FactList from '../../ui/FactList'
import LinkButton from '../../ui/LinkButton'
import { focusRing } from '../../ui/focusRing'
import { missionDetail, missionKind, payText, repFocus } from './missionsList'
import { factionSlugFor } from './missionPages'

const link = `rounded text-accent underline-offset-4 hover:underline ${focusRing}`

// The faction's own page when it has one (plan 32), else the list filtered
// by it.
function factionTo(row, factions) {
  const slug = factionSlugFor(row.giver_key, factions)
  return slug ? `/missions/faction/${encodeURIComponent(slug)}` : `/missions?giver=${encodeURIComponent(row.giver)}`
}

function Detail({ row, ctx, factions }) {
  const d = missionDetail(row, ctx)
  const facts = [
    row.giver ? { label: 'Faction', value: <Link to={factionTo(row, factions)} className={link}>{row.giver}</Link> } : null,
    ...d.facts,
  ].filter(Boolean)
  return (
    <div className="space-y-5">
      {d.warnings.length > 0 && (
        <div role="note" className="flex gap-3 rounded-lg border border-line bg-surface-raised px-4 py-3">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-ink" />
          <div className="space-y-1">
            {d.warnings.map((w) => <p key={w} className="text-base text-ink">{w}</p>)}
          </div>
        </div>
      )}
      {d.briefing
        ? <p className="max-w-prose whitespace-pre-line text-base text-ink">{d.briefing}</p>
        : <p className="text-base text-ink-muted">The game data has no briefing for this one.</p>}
      {d.notes && <p className="max-w-prose text-base text-ink-muted">{d.notes}</p>}
      {d.reward && <LinkButton to={d.reward.to} variant="secondary">{d.reward.label}</LinkButton>}
      <FactList items={facts} />
      {d.deliveries === 'random' && <p className="text-base text-ink-muted">What to deliver changes each time.</p>}
      {Array.isArray(d.deliveries) && (
        <section className="space-y-2">
          <h3 className="text-base font-semibold text-ink">What to deliver</h3>
          <ul className="list-disc space-y-1 pl-5 text-base text-ink">
            {d.deliveries.map((x) => <li key={x}>{x}</li>)}
          </ul>
        </section>
      )}
      {d.prerequisites.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-base font-semibold text-ink">Do these first</h3>
          <ol className="list-decimal space-y-1 pl-5 text-base text-ink">
            {d.prerequisites.map((p, i) => <li key={`${i}-${p}`}>{p}</li>)}
          </ol>
        </section>
      )}
      {d.reputations.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-base font-semibold text-ink">More missions for the same reputation</h3>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {d.reputations.map((r) => (
              <li key={r.key}><Link to={r.to} className={`text-base ${link}`}>{r.label}</Link></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

// ctx: { prerequisites, rep_requirements, rep_changes }. rep: the reputation
// the list is filtered by; the row then shows its change to that one.
// factions: the faction slugs that have a page.
export default function MissionRow({ row, ctx, rep, factions, open = false, hideGiver = false }) {
  const focus = rep ? repFocus(row, ctx?.rep_changes?.[row.mission_id], rep) : null
  const sub = [hideGiver ? null : row.giver, missionKind(row.category), row.is_unlawful ? 'Unlawful' : null].filter(Boolean).join(', ')
  return (
    <Disclosure
      defaultOpen={open}
      className={open ? 'ring-2 ring-accent' : ''}
      summary={
        <>
          <span className="block break-words">{row.title}</span>
          {sub && <span className="block text-sm font-normal text-ink-muted">{sub}</span>}
        </>
      }
      detail={focus || payText(row)}
    >
      <Detail row={row} ctx={ctx} factions={factions} />
    </Disclosure>
  )
}
