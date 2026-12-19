// /missions/faction/:slug on the Showroom kit (UX overhaul plan 32): a
// faction, its logo as the picture, its facts and reputation ranks, then its
// missions as links: each mission type to its own page, each board mission
// and contract to the missions list, opened there. ?type (the raw category,
// as old links have it) filters them. An old ?mission= link (the old
// slide-in panel) goes where that mission now lives.
import { Navigate, useParams, useSearchParams } from 'react-router-dom'
import { useFactionDetail } from '../../hooks/useAPI'
import useAddressFilters from '../../hooks/useAddressFilters'
import Breadcrumb from '../../ui/Breadcrumb'
import DetailLayout from '../../ui/DetailLayout'
import FactList from '../../ui/FactList'
import LinkList from '../../ui/LinkList'
import Disclosure from '../../ui/Disclosure'
import Select from '../../ui/Select'
import Button from '../../ui/Button'
import LinkButton from '../../ui/LinkButton'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import { getFactionLogo } from '../../lib/missionConstants'
import { factionTitle, factionFacts, factionMissions, factionTypeOptions, oldMissionTarget, rankRows } from './missionPages'
import { plural } from './missionsList'

const DEFAULTS = { type: '' }
const ROWS_SHOWN = 20

function Section({ id, title, children }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="font-wide text-xl font-semibold text-ink">{title}</h2>
      {children}
    </section>
  )
}

function NoSuchFaction() {
  return (
    <EmptyState
      title="No such faction"
      description="The address doesn't match a faction in the game data."
      action={<LinkButton to="/missions?view=factions">See every faction</LinkButton>}
    />
  )
}

function Missions({ data, name }) {
  const { values: f, set } = useAddressFilters(DEFAULTS)
  const options = factionTypeOptions(data)
  const { types, missions } = factionMissions(data, f.type)
  const total = factionMissions(data)
  // A link may spell the type in another case; the menu shows the one it means.
  const chosen = options.find((o) => o.value.toLowerCase() === f.type.toLowerCase())?.value ?? f.type

  if (total.types.length + total.missions.length === 0) {
    return (
      <EmptyState
        title={`No missions listed for ${name}`}
        description="The game data names no missions or contracts from this faction."
        action={<LinkButton to="/missions">See every mission</LinkButton>}
      />
    )
  }

  return (
    <div className="space-y-10">
      {options.length > 2 && (
        <Select label="Type" value={chosen} onChange={(v) => set({ type: v })} options={options} className="w-full sm:max-w-xs" />
      )}
      {types.length + missions.length === 0 && (
        <EmptyState
          title="No missions of this type"
          description={`${name} has no missions of the type in the address.`}
          action={<Button variant="secondary" onClick={() => set({ type: '' })}>Show every type</Button>}
        />
      )}
      {types.length > 0 && (
        <Section id="faction-types" title="Mission types">
          <p className="max-w-prose text-base text-ink-muted">
            The game offers these with a new target or place each time. Each page shows the rank it needs and the blueprints it rewards.
          </p>
          <LinkList label={`Mission types from ${name}`} items={types} initial={ROWS_SHOWN} />
        </Section>
      )}
      {missions.length > 0 && (
        <Section id="faction-missions" title="Missions and contracts">
          <p className="max-w-prose text-base text-ink-muted">Each opens in the missions list, with its briefing and what it needs.</p>
          <LinkList label={`Missions from ${name}`} items={missions} initial={ROWS_SHOWN} />
        </Section>
      )}
    </div>
  )
}

export default function FactionDetail() {
  const { slug } = useParams()
  const [params] = useSearchParams()
  const { data, loading, error, errorStatus, refetch } = useFactionDetail(slug)
  const oldTarget = oldMissionTarget(params.get('mission'))

  if (oldTarget) return <Navigate to={oldTarget} replace />
  if (errorStatus === 404) return <NoSuchFaction />
  if (error) {
    console.error('[faction] failed to load', slug, error)
    return <ErrorState title="This faction didn't load" description="Try again in a moment." onRetry={refetch} />
  }
  if (loading) return <LoadingState shape="detail" label="Loading faction" />
  if (!data?.faction) return <NoSuchFaction />

  const { faction, systems = [], stats = {} } = data
  const name = factionTitle({ ...faction, slug: faction.slug || slug })
  const ranks = rankRows(data.rep_ladder)
  const numbers = [
    { label: 'Missions', value: stats.mission_count },
    { label: 'Blueprint rewards', value: stats.blueprint_count },
    { label: 'Systems', value: systems.length },
  ].filter((n) => n.value > 0).map((n) => ({ ...n, value: n.value.toLocaleString() }))
  const biography = faction.biography && faction.biography !== faction.description ? faction.biography : null

  return (
    <div className="space-y-10">
      <Breadcrumb items={[{ label: 'Missions', to: '/missions' }, { label: 'Factions', to: '/missions?view=factions' }, { label: name }]} />
      <section aria-label="Faction summary">
        <DetailLayout
          src={getFactionLogo(faction.display_name) || getFactionLogo(slug)}
          fit="contain"
          name={name}
          numbers={numbers}
        >
          {faction.description && <p className="max-w-prose text-base text-ink">{faction.description}</p>}
          {biography && <p className="max-w-prose text-base text-ink-muted">{biography}</p>}
          <FactList items={factionFacts(faction, systems)} />
          {ranks.length > 0 && (
            <Disclosure
              summary={`${data.rep_ladder.scope_name} reputation ranks`}
              detail={plural(ranks.length, 'rank')}
            >
              <FactList items={ranks} />
            </Disclosure>
          )}
        </DetailLayout>
      </section>
      <Missions data={data} name={name} />
    </div>
  )
}
