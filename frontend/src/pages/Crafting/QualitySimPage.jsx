import { useSearchParams } from 'react-router-dom'
import { useCrafting } from '../../hooks/useAPI'
import Button from '../../ui/Button'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LinkButton from '../../ui/LinkButton'
import LinkList from '../../ui/LinkList'
import LoadingState from '../../ui/LoadingState'
import Pill from '../../ui/Pill'
import SearchField from '../../ui/SearchField'
import CraftingTabs from './CraftingTabs'
import QualitySim from './QualitySim'
import { CATEGORIES, blueprintName, blueprintSummary, categoryLabel, categoryOf, readCategory } from './blueprintFacts'
import { simChoices, simCounts } from './simFacts'

// /crafting/sim (UX overhaul plan 25): choose a blueprint whose materials
// change its stats, then simulate it. ?type is the category (old names such
// as weapons still open), ?q the search, ?bp the chosen blueprint.

const FIRST_ROWS = 30

export default function QualitySimPage() {
  const [params, setParams] = useSearchParams()
  const crafting = useCrafting()

  function update(changes) {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(changes)) {
        if (v === null || v === '') next.delete(k)
        else next.set(k, v)
      }
      return next
    }, { replace: 'q' in changes })
  }

  if (crafting.loading) return <CraftingTabs current="sim"><LoadingState label="Loading blueprints" /></CraftingTabs>
  if (crafting.error || !crafting.data?.blueprints) {
    return (
      <CraftingTabs current="sim">
        <ErrorState title="The blueprints didn't load" description="Check your connection, then try again." onRetry={crafting.refetch} />
      </CraftingTabs>
    )
  }

  const blueprints = crafting.data.blueprints
  const bpParam = params.get('bp')

  if (bpParam) {
    const bp = blueprints.find((b) => String(b.id) === bpParam)
    if (!bp) {
      return (
        <CraftingTabs current="sim">
          <EmptyState
            title="Blueprint not found"
            description="There is no blueprint at this address. It may have been removed from the game."
            action={<LinkButton to="/crafting/sim">Choose another blueprint</LinkButton>}
          />
        </CraftingTabs>
      )
    }
    const category = categoryOf(bp)
    return (
      <CraftingTabs current="sim">
        <div className="space-y-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-wide text-xl font-semibold text-ink">{blueprintName(bp)}</h2>
              <p className="text-base text-ink-muted">{blueprintSummary(bp)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {categoryLabel(category) && (
                <LinkButton to={`/crafting/sim?type=${category}`} variant="secondary">{`All ${categoryLabel(category)}`}</LinkButton>
              )}
              <LinkButton to={`/crafting/${bp.id}`} variant="quiet">Blueprint details</LinkButton>
            </div>
          </div>
          <QualitySim key={bp.id} blueprint={bp} />
        </div>
      </CraftingTabs>
    )
  }

  const category = readCategory(params.get('type'), null)
  const q = params.get('q') || ''
  const counts = simCounts(blueprints)
  const choices = simChoices(blueprints, category, q)

  return (
    <CraftingTabs current="sim">
      <div className="space-y-6">
        <p className="max-w-prose text-base text-ink-muted">
          Choose a blueprint to see what better materials do to the item you craft. Only blueprints whose materials change a stat are listed.
        </p>
        <div role="group" aria-label="Category" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
          {CATEGORIES.filter((c) => counts[c.id] > 0).map((c) => (
            <Pill key={c.id} selected={category === c.id} onClick={() => update({ type: c.id })} className="shrink-0">
              {c.label}
              <span className="tabular-nums">{counts[c.id].toLocaleString('en-US')}</span>
            </Pill>
          ))}
        </div>
        <SearchField
          label="Search blueprints"
          placeholder="Search by name or kind"
          value={q}
          onChange={(v) => update({ q: v })}
          className="max-w-md"
        />
        {choices.length === 0 ? (
          <EmptyState
            title="No blueprints match"
            description="Try a different search or category."
            action={<Button variant="secondary" onClick={() => update({ q: null })}>Show all blueprints</Button>}
          />
        ) : (
          <LinkList label="Blueprints to simulate" items={choices} initial={FIRST_ROWS} />
        )}
      </div>
    </CraftingTabs>
  )
}
