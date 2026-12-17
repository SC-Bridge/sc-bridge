import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { Maximize2 } from 'lucide-react'
import { usePaintDetail } from '../hooks/useAPI'
import { renderUrl } from '../lib/renders'
import RenderViewer from '../components/RenderViewer'
import Breadcrumb from '../ui/Breadcrumb'
import DetailLayout from '../ui/DetailLayout'
import ListRow from '../ui/ListRow'
import IconButton from '../ui/IconButton'
import FactList from '../ui/FactList'
import LinkButton from '../ui/LinkButton'
import EmptyState from '../ui/EmptyState'
import ErrorState from '../ui/ErrorState'
import LoadingState from '../ui/LoadingState'
import { absolute, paintHero } from './Paints/paintImages'

// A paint on the shared detail layout (UX overhaul plan 19): the paint on its
// first hull at full stage size, then every ship it fits, each a link to the
// ship and, where there is a render, a button for the large view on that hull.

const FIRST_HULL = 'first'

const crumbs = (name) => [{ label: 'Paints', to: '/paints' }, { label: name }]

export default function PaintDetail() {
  const { slug } = useParams()
  const decoded = slug ? decodeURIComponent(slug) : ''
  const { data, loading, error, errorStatus, refetch } = usePaintDetail(decoded)
  const [searchParams] = useSearchParams()
  // The hull whose large view is open (an entry of data.hull_renders), or null.
  // A link with ?render=<variant> opens the first hull's view (FIRST_HULL until
  // the paint has loaded); the viewer selects that variant from the URL.
  const [viewerHull, setViewerHull] = useState(() => (searchParams.has('render') ? FIRST_HULL : null))

  if (loading) return <LoadingState shape="detail" label="Loading paint" />
  if ((error && errorStatus === 404) || (!error && !data)) {
    return (
      <EmptyState
        title="Paint not found"
        description="There is no paint at this address. It may have been renamed or removed."
        action={<LinkButton to="/paints">All paints</LinkButton>}
      />
    )
  }
  if (error) {
    return <ErrorState title="Couldn't load this paint" description="Check your connection, then try again." onRetry={refetch} />
  }

  const hullRenders = data.hull_renders || []
  const hullBySlug = new Map(hullRenders.map((h) => [h.vehicle_slug, h]))
  const openHull = viewerHull === FIRST_HULL ? hullRenders[0] ?? null : viewerHull
  const vehicles = data.vehicles || []

  return (
    <div className="space-y-8">
      <Breadcrumb items={crumbs(data.name)} />
      <section aria-label="Paint summary">
        <DetailLayout
          src={paintHero(data)}
          name={data.name}
          maker={data.manufacturer_name}
          onOpen={hullRenders.length > 0 ? () => setViewerHull(hullRenders[0]) : undefined}
          openLabel="Open large view"
        >
          {data.description && <p className="max-w-prose whitespace-pre-line text-base text-ink">{data.description}</p>}
          <FactList
            title="Game data"
            items={[
              { label: 'Class name', value: data.class_name },
              { label: 'UUID', value: data.uuid ? <span className="break-all">{data.uuid}</span> : null },
            ]}
          />
        </DetailLayout>
      </section>

      <section aria-labelledby="paint-ships" className="space-y-4">
        <h2 id="paint-ships" className="font-wide text-lg font-semibold text-ink">
          {vehicles.length === 1 ? 'Fits 1 ship' : `Fits ${vehicles.length} ships`}
        </h2>
        {vehicles.length === 0 ? (
          <p className="text-base text-ink-muted">No ships are linked to this paint.</p>
        ) : (
          <ul aria-label="Ships this paint fits" className="grid gap-3 lg:grid-cols-2">
            {vehicles.map((v) => {
              const hull = hullBySlug.get(v.slug)
              return (
                <li key={v.id} className="relative">
                  <ListRow
                    to={`/ships/${v.slug}`}
                    src={hull ? renderUrl(hull.render, 512) : absolute(v.image_url)}
                    name={v.name}
                    maker={v.manufacturer_name}
                    className={hull ? 'pr-16' : ''}
                  />
                  {/* A sibling of the link, not inside it: a button cannot sit in a link. */}
                  {hull && (
                    <IconButton
                      label={`View ${data.name} on ${v.name}`}
                      icon={Maximize2}
                      onClick={() => setViewerHull(hull)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 border border-line bg-surface-card"
                    />
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {openHull && (
        <RenderViewer
          kind="vehicle"
          itemKey={openHull.item_key}
          initialVariant={data.class_name?.toLowerCase() ?? ''}
          title={`${data.name} on ${openHull.vehicle_name}`}
          onClose={() => setViewerHull(null)}
        />
      )}
    </div>
  )
}
