// The Reputation tab of /missions (UX overhaul plan 31): the factions whose
// reputation a player builds, each linking to its page, and the career
// reputations (Affinity, Security, …), each linking to the missions that
// change it. givers: the useMissionGivers() result; rows: the folded rows.
import LinkList from '../../ui/LinkList'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import EmptyState from '../../ui/EmptyState'
import { factionReputations, careerReputations } from './missionsList'

function Section({ title, children }) {
  return (
    <section className="space-y-3">
      <h3 className="text-lg font-semibold text-ink">{title}</h3>
      {children}
    </section>
  )
}

export default function MissionReputation({ givers, rows }) {
  const careers = careerReputations(rows)
  let factions
  if (givers.error) {
    console.error('[missions] factions failed to load', givers.error)
    factions = <ErrorState title="The factions didn't load" description="Try again in a moment." onRetry={givers.refetch} />
  } else if (givers.loading || !givers.data) {
    factions = <LoadingState shape="list" label="Loading factions" />
  } else {
    const list = factionReputations(givers.data)
    factions = list.length
      ? <LinkList label="Faction reputation" items={list} />
      : <EmptyState title="No faction reputations" description="The game data names no faction whose reputation a player builds." />
  }
  return (
    <div className="space-y-8">
      <Section title="Faction reputation">{factions}</Section>
      <Section title="Career reputation">
        {careers.length
          ? <LinkList label="Career reputation" items={careers} />
          : <EmptyState title="No career reputations" description="No mission in the game data changes a career reputation." />}
      </Section>
    </div>
  )
}
