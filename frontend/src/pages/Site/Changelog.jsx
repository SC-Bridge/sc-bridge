import { useMemo } from 'react'
import { useChangelog } from '../../hooks/useAPI'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import Tag from '../../ui/Tag'
import SiteDoc from './SiteDoc'
import { groupChangelogByDate, categoryMeta } from '../changelogHelpers'
import { groupHeading, showableEntries } from './siteFacts'

// /changelog: what changed on SC Bridge, newest first, a section per day.
export default function Changelog() {
  const { data, loading, error, refetch } = useChangelog()
  const groups = useMemo(() => groupChangelogByDate(showableEntries(data)), [data])

  let body
  if (loading && !data) body = <LoadingState label="Loading the changelog" />
  else if (error) {
    body = (
      <ErrorState
        title="Unable to load the changelog"
        description="Check your connection and try again."
        onRetry={refetch}
      />
    )
  } else if (groups.length === 0) {
    body = <EmptyState title="No changes listed yet" description="New features and fixes will show here." />
  } else {
    body = groups.map((group) => (
      <section key={group.date} className="space-y-4">
        <h2 className="flex flex-wrap items-baseline gap-3 border-b border-line pb-2 font-wide text-xl font-semibold text-ink">
          {groupHeading(group)}
          {group.version && <span className="text-base font-normal text-ink-muted">Version {group.version}</span>}
        </h2>
        <ul className="space-y-5">
          {group.entries.map((entry) => (
            <li key={entry.id} className="space-y-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Tag strong={entry.category === 'feature'}>{categoryMeta(entry.category).label}</Tag>
                <h3 className="text-base font-semibold text-ink">{entry.title}</h3>
              </div>
              {entry.description && <p className="text-base text-ink-muted">{entry.description}</p>}
            </li>
          ))}
        </ul>
      </section>
    ))
  }

  return (
    <SiteDoc title="Changelog" description="What’s new on SC Bridge, newest first.">
      {body}
    </SiteDoc>
  )
}
