import { useState } from 'react'
import { useShipPaints, useOwnedPaints } from '../../hooks/useAPI'
import { renderUrl } from '../../lib/renders'
import Segmented from '../../ui/Segmented'
import Tile from '../../ui/Tile'
import ListRow from '../../ui/ListRow'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'

// Paints tab of the ship detail page (UX overhaul plan 16b): every paint for
// this hull as a tile or row linking to the paint's own page, the default
// paint first. Signed in, each says whether you own it.

const absolute = (url) => (url?.startsWith('http') ? url : null)

// The render, else the paint's own RSI image (a few paints have no render).
function picture(paint) {
  if (paint.render) return renderUrl(paint.render, 512)
  return absolute(paint.image_url_medium) || absolute(paint.image_url_small) || absolute(paint.image_url)
}

const VIEWS = [{ value: 'tiles', label: 'Tiles' }, { value: 'rows', label: 'Rows' }]

function status(paint, isAuthed, ownedSet) {
  const parts = []
  if (paint.is_default) parts.push('Default')
  if (isAuthed) parts.push(ownedSet.has(paint.id) ? 'Owned' : 'Not collected')
  return parts.join(', ') || null
}

export default function PaintsTab({ slug, isAuthed }) {
  const { data: paints, loading, error, refetch } = useShipPaints(slug)
  const { ownedSet } = useOwnedPaints()
  const [view, setView] = useState('tiles')

  if (loading) return <LoadingState shape="grid" label="Loading paints" />
  if (error) {
    return <ErrorState title="Couldn't load this ship's paints" description="Check your connection, then try again." onRetry={refetch} />
  }
  if (!paints || paints.length === 0) {
    return <EmptyState title="No paints yet" description="No paints are listed for this ship." />
  }

  const sorted = [...paints].sort((a, b) => Number(Boolean(b.is_default)) - Number(Boolean(a.is_default)))
  const owned = isAuthed ? paints.filter((p) => ownedSet.has(p.id)).length : 0
  const count = `${paints.length} ${paints.length === 1 ? 'paint' : 'paints'}${isAuthed ? `, ${owned} owned` : ''}`
  const Item = view === 'rows' ? ListRow : Tile

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-base text-ink-muted">{count}</p>
        <Segmented label="View" options={VIEWS} value={view} onChange={setView} />
      </div>
      <ul
        aria-label="Paints"
        data-view={view}
        className={view === 'rows' ? 'space-y-3' : 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'}
      >
        {sorted.map((paint) => (
          <li key={paint.id}>
            <Item
              to={`/paints/${encodeURIComponent(paint.slug)}`}
              src={picture(paint)}
              name={paint.name}
              maker={status(paint, isAuthed, ownedSet)}
              className="h-full"
            />
          </li>
        ))}
      </ul>
    </div>
  )
}
