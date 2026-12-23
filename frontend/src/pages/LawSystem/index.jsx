// /law on the Showroom kit (UX overhaul plan 39): the law system reference.
// Kit Tabs in ?tab (infractions, the default, jurisdictions); a tab switch
// keeps only ?search. Infractions are grouped Felonies then Misdemeanors,
// each a Disclosure that opens to its description, facts, triggers in words
// and the jurisdictions that change it. A jurisdiction opens to its facts and
// only the infractions it changes.
import { useSearchParams } from 'react-router-dom'
import { useAPI } from '../../hooks/useAPI'
import useAddressFilters from '../../hooks/useAddressFilters'
import PageHeader from '../../ui/PageHeader'
import Tabs from '../../ui/Tabs'
import SearchField from '../../ui/SearchField'
import Disclosure from '../../ui/Disclosure'
import FactList from '../../ui/FactList'
import Button from '../../ui/Button'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import { infractionGroups, infractionFacts, jurisdictionRows, count } from './lawFacts'

const DEFAULTS = { tab: 'infractions', search: '' }
const TABS = [{ id: 'infractions', label: 'Infractions' }, { id: 'jurisdictions', label: 'Jurisdictions' }]
const DESCRIPTION = 'What counts as a crime, what it costs you and how each jurisdiction enforces it.'

function SubHeading({ children }) {
  return <h3 className="text-sm font-semibold text-ink">{children}</h3>
}

function Infraction({ row }) {
  const { raw, triggers, changes } = row
  return (
    <Disclosure summary={row.name} detail={row.detail}>
      <div className="space-y-4">
        {raw.description && <p className="max-w-prose text-ink-muted">{raw.description}</p>}
        <FactList items={infractionFacts(raw)} />
        {triggers.length > 0 && (
          <div className="space-y-1">
            <SubHeading>Triggered by</SubHeading>
            <p className="text-ink-muted">{triggers.join(', ')}</p>
          </div>
        )}
        {changes.length > 0 && (
          <div className="space-y-1">
            <SubHeading>Jurisdictions that change it</SubHeading>
            <ul className="space-y-1 text-ink-muted">
              {changes.map((c) => <li key={c.key}>{c.text}</li>)}
            </ul>
          </div>
        )}
      </div>
    </Disclosure>
  )
}

function Jurisdiction({ row }) {
  return (
    <Disclosure summary={row.name} detail={row.detail}>
      <div className="space-y-4">
        <FactList items={row.facts} />
        <div className="space-y-1">
          <SubHeading>Changes to the standard law</SubHeading>
          {row.changes.length > 0 ? (
            <>
              <ul className="space-y-1 text-ink-muted">
                {row.changes.map((c) => <li key={c.key}>{`${c.name}: ${c.text}`}</li>)}
              </ul>
              <p className="text-ink-muted">Every other infraction applies as standard.</p>
            </>
          ) : (
            <p className="text-ink-muted">Every infraction applies as standard.</p>
          )}
        </div>
      </div>
    </Disclosure>
  )
}

function Empty({ noun, onClear }) {
  return (
    <EmptyState
      title={`No ${noun} matches`}
      description="Try a different search."
      action={<Button variant="secondary" onClick={onClear}>Clear the search</Button>}
    />
  )
}

function Infractions({ data, search, onSearch }) {
  const groups = infractionGroups(data, search)
  const total = groups.reduce((n, g) => n + g.rows.length, 0)
  return (
    <div className="space-y-6 pt-5">
      <SearchField label="Search infractions" value={search} onChange={onSearch} className="w-full sm:max-w-sm" />
      <p className="text-sm text-ink-muted" aria-live="polite">{count(total, 'infraction')}</p>
      {groups.length === 0 && <Empty noun="infraction" onClear={() => onSearch('')} />}
      {groups.map((g) => (
        <section key={g.key} aria-labelledby={`law-${g.key}`} className="space-y-3">
          <h2 id={`law-${g.key}`} className="font-wide text-xl font-semibold text-ink">{`${g.title} (${g.rows.length})`}</h2>
          <ul aria-label={g.title} className="space-y-2">
            {g.rows.map((r) => <li key={r.key}><Infraction row={r} /></li>)}
          </ul>
        </section>
      ))}
    </div>
  )
}

function Jurisdictions({ data, search, onSearch }) {
  const rows = jurisdictionRows(data, search)
  return (
    <div className="space-y-6 pt-5">
      <SearchField label="Search jurisdictions" value={search} onChange={onSearch} className="w-full sm:max-w-sm" />
      <p className="text-sm text-ink-muted" aria-live="polite">{count(rows.length, 'jurisdiction')}</p>
      {rows.length ? (
        <ul aria-label="Jurisdictions" className="space-y-2">
          {rows.map((r) => <li key={r.key}><Jurisdiction row={r} /></li>)}
        </ul>
      ) : <Empty noun="jurisdiction" onClear={() => onSearch('')} />}
    </div>
  )
}

export default function LawSystem() {
  const { data, loading, error, refetch } = useAPI('/gamedata/law')
  const { values: f, set } = useAddressFilters(DEFAULTS)
  const [, setParams] = useSearchParams()
  const tab = TABS.some((t) => t.id === f.tab) ? f.tab : 'infractions'

  function changeTab(id) {
    const next = new URLSearchParams()
    if (id !== DEFAULTS.tab) next.set('tab', id)
    if (f.search) next.set('search', f.search)
    setParams(next)
  }
  const onSearch = (v) => set({ search: v }, { replace: true })

  let body
  if (error && !data) {
    console.error('[law] failed to load', error)
    body = <ErrorState title="The law system didn't load" description="Check your connection, then try again." onRetry={refetch} />
  } else if (loading || !data) {
    body = <LoadingState shape="list" label="Loading the law system" />
  } else {
    const Panel = tab === 'jurisdictions' ? Jurisdictions : Infractions
    body = (
      <Tabs
        label="Law system"
        value={tab}
        onChange={changeTab}
        tabs={TABS.map((t) => ({ ...t, content: t.id === tab ? <Panel data={data} search={f.search} onSearch={onSearch} /> : null }))}
      />
    )
  }

  return (
    <div className="space-y-8">
      <PageHeader title="Law system" description={DESCRIPTION} />
      {body}
    </div>
  )
}
