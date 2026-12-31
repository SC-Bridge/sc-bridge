// The Factions tab of /missions (UX overhaul plan 31): every faction that
// gives missions, those with blueprint rewards first, each a tile linking to
// its page. givers: the useMissionGivers() result.
import SearchField from '../../ui/SearchField'
import Tile from '../../ui/Tile'
import { lineUpNumbers } from '../../ui/showroomNumbers'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import { factionTiles } from './missionsList'

function Gallery({ title, tiles }) {
  if (tiles.length === 0) return null
  return (
    <section className="space-y-3">
      <h3 className="text-lg font-semibold text-ink">{title}</h3>
      <ul aria-label={title} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {lineUpNumbers(tiles, { where: title }).map(({ key, ...t }) => (
          <li key={key}><Tile stage={false} className="h-full" {...t} /></li>
        ))}
      </ul>
    </section>
  )
}

export default function MissionFactions({ givers, q, onSearch }) {
  if (givers.error) {
    console.error('[missions] factions failed to load', givers.error)
    return <ErrorState title="The factions didn't load" description="Try again in a moment." onRetry={givers.refetch} />
  }
  if (givers.loading || !givers.data) return <LoadingState shape="grid" label="Loading factions" />
  const { withBlueprints, others } = factionTiles(givers.data, q)
  return (
    <div className="space-y-8">
      <SearchField label="Search factions" value={q} onChange={onSearch} className="w-full sm:max-w-sm" />
      {withBlueprints.length + others.length === 0
        ? <EmptyState title="No faction matches" description="Check the spelling, or clear the search to see every faction." />
        : (
          <>
            <Gallery title="With blueprint rewards" tiles={withBlueprints} />
            <Gallery title={withBlueprints.length ? 'Other factions' : 'Factions'} tiles={others} />
          </>
        )}
    </div>
  )
}
