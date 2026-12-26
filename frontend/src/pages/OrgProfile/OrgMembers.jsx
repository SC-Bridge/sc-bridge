import { useEffect, useMemo } from 'react'
import { useOrgMembers } from '../../hooks/useAPI'
import Tag from '../../ui/Tag'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { memberRows, plural } from './orgProfileFacts'

// Who is in the org: owners first, then admins, then members by name.

function Avatar({ name, image }) {
  if (image) return <img src={image} alt="" className="size-10 shrink-0 rounded-full border border-line object-cover" />
  return (
    <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface-raised text-base text-ink-muted">
      {name[0].toUpperCase()}
    </span>
  )
}

export default function OrgMembers({ slug }) {
  const { data, loading, error, refetch } = useOrgMembers(slug)
  const members = useMemo(() => memberRows(data?.members), [data])

  useEffect(() => {
    if (error) console.error('Org members did not load', error)
  }, [error])

  if (loading) return <LoadingState label="Loading the members" />
  if (error) return <ErrorState title="The members didn't load" description="Check your connection and try again." onRetry={refetch} />

  return (
    <div className="space-y-4">
      <p className="text-base text-ink-muted">{plural(members.length, 'member')} on SC Bridge.</p>
      <ul aria-label="Members" className="divide-y divide-line rounded-xl border border-line bg-surface-card">
        {members.map((m) => (
          <li key={m.key} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <Avatar name={m.name} image={m.image} />
            <div className="min-w-0 flex-1">
              <p className="break-words text-base text-ink">{m.name}</p>
              {m.joined && <p className="text-sm text-ink-muted">Joined {m.joined}</p>}
            </div>
            <Tag strong={m.rank === 0}>{m.role}</Tag>
          </li>
        ))}
      </ul>
    </div>
  )
}
