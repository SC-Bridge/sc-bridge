// /missions/:key on the Showroom kit (UX overhaul plan 32): one faction's
// mission type. Its title is the type, with the faction one click away; then
// the rank each difficulty needs, the blueprints it rewards (each a link to
// the blueprint) and the kinds of place it sends players (each a location
// page). The faction's logo is the picture.
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMissionDetail } from '../../hooks/useAPI'
import Breadcrumb from '../../ui/Breadcrumb'
import DetailLayout from '../../ui/DetailLayout'
import FactList from '../../ui/FactList'
import LinkList from '../../ui/LinkList'
import Tile from '../../ui/Tile'
import Button from '../../ui/Button'
import LinkButton from '../../ui/LinkButton'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import { focusRing } from '../../ui/focusRing'
import { renderUrl } from '../../lib/renders'
import { getFactionLogo, GUILD_LABELS } from '../../lib/missionConstants'
import { missionTypeTitle, typeDescription, tierRows, blueprintGroups, areaLocations, factionTitle } from './missionPages'

const link = `rounded text-accent underline-offset-4 hover:underline ${focusRing}`
const TILES_SHOWN = 8

function Section({ id, title, children }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="font-wide text-xl font-semibold text-ink">{title}</h2>
      {children}
    </section>
  )
}

function BlueprintGroup({ group }) {
  const [all, setAll] = useState(false)
  const shown = all ? group.items : group.items.slice(0, TILES_SHOWN)
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold text-ink">
        {group.title}
        <span className="ml-2 text-base font-normal text-ink-muted">{(group.items.length + group.unnamed).toLocaleString()}</span>
      </h3>
      {group.items.length > 0 && (
        <ul aria-label={`${group.title} blueprints`} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((b) => (
            <li key={b.id}>
              <Tile to={b.to} src={renderUrl(b.render, 512)} name={b.name} fit="contain" className="h-full" />
            </li>
          ))}
        </ul>
      )}
      {group.unnamed > 0 && (
        <p className="text-base text-ink-muted">
          {group.unnamed === 1
            ? `1 ${group.title.toLowerCase()} blueprint the game data names only by code, so it is not shown.`
            : `${group.unnamed.toLocaleString()} ${group.title.toLowerCase()} blueprints the game data names only by code, so they are not shown.`}
        </p>
      )}
      {group.items.length > TILES_SHOWN && !all && (
        <Button variant="secondary" onClick={() => setAll(true)}>
          Show all {group.items.length.toLocaleString()} {group.title.toLowerCase()} blueprints
        </Button>
      )}
    </div>
  )
}

function NoSuchMission() {
  return (
    <EmptyState
      title="No such mission"
      description="The address doesn't match a mission in the game data."
      action={<LinkButton to="/missions">See every mission</LinkButton>}
    />
  )
}

export default function MissionDetail() {
  const { key } = useParams()
  const { data, loading, error, errorStatus, refetch } = useMissionDetail(key)

  if (errorStatus === 404) return <NoSuchMission />
  if (error) {
    console.error('[mission] failed to load', key, error)
    return <ErrorState title="This mission didn't load" description="Try again in a moment." onRetry={refetch} />
  }
  if (loading) return <LoadingState shape="detail" label="Loading mission" />
  if (!data?.generator) return <NoSuchMission />

  const { generator: gen, systems = [], tiers = [], all_blueprints: blueprints = [] } = data
  const title = missionTypeTitle(gen)
  const faction = factionTitle({ slug: gen.faction_slug, display_name: gen.display_name })
  const factionTo = gen.faction_slug ? `/missions/faction/${encodeURIComponent(gen.faction_slug)}` : null
  const tierList = tierRows(tiers)
  const groups = blueprintGroups(blueprints)
  const places = areaLocations(gen.mission_type)
  const description = typeDescription(gen.mission_type)
  const numbers = [
    { label: 'Blueprint rewards', value: blueprints.length },
    { label: 'Difficulties', value: tierList.length },
    { label: 'Systems', value: systems.length },
  ].filter((n) => n.value > 0).map((n) => ({ ...n, value: n.value.toLocaleString() }))
  const facts = [
    { label: 'Guild', value: GUILD_LABELS[gen.guild] || null },
    { label: 'Law', value: gen.is_lawful == null ? null : gen.is_lawful ? 'Lawful' : 'Unlawful' },
    { label: 'Systems', value: systems.length ? systems.join(', ') : null },
  ]

  return (
    <div className="space-y-10">
      <Breadcrumb
        items={[
          { label: 'Missions', to: '/missions' },
          ...(factionTo ? [{ label: faction, to: factionTo }] : []),
          { label: title },
        ]}
      />
      <section aria-label="Mission summary">
        <DetailLayout
          src={getFactionLogo(gen.display_name) || getFactionLogo(gen.faction_slug)}
          fit="contain"
          name={title}
          maker={factionTo ? <Link to={factionTo} className={link}>{faction}</Link> : faction}
          numbers={numbers}
        >
          {description && <p className="max-w-prose text-base text-ink">{description}</p>}
          <FactList items={facts} />
        </DetailLayout>
      </section>

      {tierList.length > 0 && (
        <Section id="mission-difficulty" title="Difficulty">
          <p className="max-w-prose text-base text-ink-muted">
            The rank each difficulty needs with {faction}, and the reputation it earns. Harder missions pay more; the game sets the pay as it offers them.
          </p>
          <LinkList label="Difficulties" items={tierList} />
        </Section>
      )}

      {groups.length > 0 && (
        <Section id="mission-rewards" title="Blueprint rewards">
          <p className="max-w-prose text-base text-ink-muted">
            Finishing one can reward any of these blueprints. The chance is the same at every difficulty.
          </p>
          {groups.map((g) => <BlueprintGroup key={g.kind} group={g} />)}
        </Section>
      )}

      {places.length > 0 && (
        <Section id="mission-places" title="Where it sends you">
          <p className="max-w-prose text-base text-ink-muted">
            The kinds of place this mission commonly uses, and the loot found there. Which place a mission picks varies.
          </p>
          <LinkList label="Places" items={places} />
        </Section>
      )}
    </div>
  )
}
