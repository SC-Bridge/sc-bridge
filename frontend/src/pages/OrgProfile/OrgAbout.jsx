import FactList from '../../ui/FactList'
import Disclosure from '../../ui/Disclosure'
import EmptyState from '../../ui/EmptyState'
import LinkButton from '../../ui/LinkButton'
import RichText from '../../ui/RichText'
import { rsiFacts } from './orgProfileFacts'

// What the org says about itself on RSI: its facts, then its history,
// manifesto and charter, each closed until opened.

const SECTIONS = [
  { id: 'history', label: 'History', field: 'rsi_history_html' },
  { id: 'manifesto', label: 'Manifesto', field: 'rsi_manifesto_html' },
  { id: 'charter', label: 'Charter', field: 'rsi_charter_html' },
]

export default function OrgAbout({ org, slug }) {
  const sections = SECTIONS.filter((s) => org[s.field])
  const facts = rsiFacts(org)
  const hasFacts = facts.some((f) => f.value)

  if (sections.length === 0 && !hasFacts) {
    return (
      <EmptyState
        title="Nothing from RSI yet"
        description="Sync the org from RSI in its settings to bring in its history, manifesto and charter."
        action={org.callerRole === 'owner' ? <LinkButton to={`/orgs/${slug}/settings`}>Open org settings</LinkButton> : undefined}
      />
    )
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <FactList title="On RSI" items={facts} />
      {sections.length > 0 && (
        <ul aria-label="From the org's RSI page" className="space-y-2">
          {sections.map((s) => (
            <li key={s.id}>
              <Disclosure summary={s.label}>
                <RichText html={org[s.field]} />
              </Disclosure>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
