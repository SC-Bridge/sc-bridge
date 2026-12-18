// /poi/:slug and /poi/:type/:slug on the Showroom kit (UX overhaul plan 30).
// A location: its parents as a breadcrumb, then its shops, missions, loot,
// the places inside it and the places nearby, each a link. An alias address
// (/poi/Kareah) stays as it is: the loot data is keyed by it, and the
// canonical address returns no loot. A place that is not on the star map (a
// cave, an outpost: most of the Locations list) shows its loot from the loot
// data instead of "not found".
// /poi/shop/:slug is one shop's page; /poi/npc/:code goes to that faction's
// NPC loadouts (the loot data keys NPC drops by loadout, so the old faction
// view was always empty).
import { useEffect } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { usePOI, usePOIChildren, useLootLocationDetail } from '../../hooks/useAPI'
import Breadcrumb from '../../ui/Breadcrumb'
import DetailLayout from '../../ui/DetailLayout'
import LinkList from '../../ui/LinkList'
import LinkButton from '../../ui/LinkButton'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import LocationLoot from './LocationLoot'
import ShopDetail from './ShopDetail'
import { locationCrumbs, locationKind, shopLinks, missionLinks, placeLinks, lootPools, containerLoot, lootOnlyPlace } from './locationFacts'
import { plural } from './locationsList'

function Section({ id, title, children }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="font-wide text-xl font-semibold text-ink">{title}</h2>
      {children}
    </section>
  )
}

function SectionError({ what, onRetry }) {
  return <ErrorState title={`The ${what} here didn't load`} description="Try again in a moment." onRetry={onRetry} />
}

function Missions({ envelope, onRetry }) {
  const { rows, unnamed, failed } = missionLinks(envelope)
  useEffect(() => {
    if (unnamed > 0) console.warn(`[location] ${unnamed} missions have no readable name, left out`)
  }, [unnamed])
  if (failed) return <SectionError what="missions" onRetry={onRetry} />
  return (
    <div className="space-y-3">
      <LinkList label="Missions here" items={rows} initial={12} />
      {unnamed > 0 && (
        <p className="text-sm text-ink-muted">
          {rows.length > 0
            ? `${plural(unnamed, 'more mission')} ${unnamed === 1 ? 'has' : 'have'} no readable name yet.`
            : `${plural(unnamed, 'mission')} here ${unnamed === 1 ? 'has' : 'have'} no readable name yet.`}
        </p>
      )}
    </div>
  )
}

// Asked for by the canonical slug: the alias one (Kareah) has no list. A
// place with no list (404) has nothing inside it.
function PlacesInside({ slug, name }) {
  const { data, loading, error, errorStatus, refetch } = usePOIChildren(slug)
  if (errorStatus === 404) return null
  if (error) {
    return (
      <Section id="location-inside" title={`Places inside ${name}`}>
        <ErrorState title="The places inside this location didn't load" description="Try again in a moment." onRetry={refetch} />
      </Section>
    )
  }
  if (loading) return <LoadingState label="Loading places inside" />
  const rows = placeLinks(data?.children)
  if (rows.length === 0) return null
  return (
    <Section id="location-inside" title={`Places inside ${name}`}>
      <LinkList label={`Places inside ${name}`} items={rows} initial={12} />
    </Section>
  )
}

function NoSuchLocation() {
  return (
    <EmptyState
      title="No such location"
      description="The address doesn't match a location in the game data."
      action={<LinkButton to="/poi">Browse locations</LinkButton>}
    />
  )
}

function LootOnlyPage({ slug }) {
  const { data, loading, error, refetch } = useLootLocationDetail('container', slug)
  if (error) {
    console.error('[location] loot failed to load', slug, error)
    return <ErrorState title="This location's loot didn't load" description="Try again in a moment." onRetry={refetch} />
  }
  if (loading || !data) return <LoadingState shape="detail" label="Loading location" />
  const total = containerLoot(data.items).total
  if (total === 0) return <NoSuchLocation />
  const place = lootOnlyPlace(slug)
  return (
    <div className="space-y-10">
      <Breadcrumb items={[{ label: 'Locations', to: '/poi' }, { label: place.name }]} />
      <section aria-label="Location summary">
        <DetailLayout stage={false} name={place.name} maker={place.kind} numbers={[{ label: 'Loot items', value: total.toLocaleString() }]}>
          <p className="max-w-prose text-base text-ink-muted">
            This place isn't on the star map, so the game data has no shops, missions or parent location for it.
          </p>
        </DetailLayout>
      </section>
      <Section id="location-loot" title="Loot">
        <LocationLoot items={data.items} />
      </Section>
    </div>
  )
}

function LocationPage({ slug }) {
  const { data, loading, error, errorStatus, refetch } = usePOI(slug)

  if (errorStatus === 404) return <LootOnlyPage slug={slug} />
  if (error) {
    console.error('[location] failed to load', slug, error)
    return <ErrorState title="This location didn't load" description="Try again in a moment." onRetry={refetch} />
  }
  if (loading) return <LoadingState shape="detail" label="Loading location" />
  if (!data?.location) return <NoSuchLocation />

  const { location, shops, loot_pools: loot, missions, siblings } = data
  const shopList = shopLinks(shops)
  const missionCount = missionLinks(missions).rows.length
  const lootTotal = lootPools(loot).total
  const nearby = placeLinks(siblings?.data)
  const parent = (location.hierarchy || [])[0] || null
  const numbers = [
    { label: 'Shops', value: shopList.rows.length },
    { label: 'Missions', value: missionCount },
    { label: 'Loot items', value: lootTotal },
  ].filter((n) => n.value > 0).map((n) => ({ ...n, value: n.value.toLocaleString() }))
  const nothingHere = !shopList.failed && shopList.rows.length === 0 && !missions?.partial && !(missions?.count > 0) && !loot?.partial && lootTotal === 0

  return (
    <div className="space-y-10">
      <Breadcrumb items={locationCrumbs(location)} />

      <section aria-label="Location summary">
        <DetailLayout stage={false} name={location.name} maker={locationKind(location.type)} numbers={numbers}>
          {location.description && <p className="max-w-prose text-base text-ink">{location.description}</p>}
        </DetailLayout>
      </section>

      {nothingHere && (
        <EmptyState
          title="Nothing recorded here yet"
          description="The game data lists no shops, missions or loot at this place. The places inside it or nearby may have some."
        />
      )}

      {(shopList.failed || shopList.rows.length > 0) && (
        <Section id="location-shops" title="Shops">
          {shopList.failed
            ? <SectionError what="shops" onRetry={refetch} />
            : <LinkList label="Shops here" items={shopList.rows} initial={12} />}
        </Section>
      )}

      {(missions?.partial || missions?.count > 0) && (
        <Section id="location-missions" title="Missions">
          <Missions envelope={missions} onRetry={refetch} />
        </Section>
      )}

      {(loot?.partial || lootTotal > 0) && (
        <Section id="location-loot" title="Loot">
          {lootPools(loot).failed ? <SectionError what="loot pools" onRetry={refetch} /> : <LocationLoot envelope={loot} />}
        </Section>
      )}

      <PlacesInside slug={location.canonical_slug || slug} name={location.name} />

      {nearby.length > 0 && (
        <Section id="location-nearby" title="Nearby">
          <LinkList label="Nearby" items={nearby} />
          {siblings.truncated && parent && (
            <LinkButton to={`/poi/at/${encodeURIComponent(parent.slug)}`} variant="quiet">
              {`See every place in ${parent.name}`}
            </LinkButton>
          )}
        </Section>
      )}
    </div>
  )
}

export default function LocationDetail() {
  const { type, slug } = useParams()
  const decoded = slug ? decodeURIComponent(slug) : ''
  if (type === 'npc') return <Navigate to={`/npc-loadouts?faction=${encodeURIComponent(decoded)}`} replace />
  if (type === 'shop') return <ShopDetail slug={decoded} />
  return <LocationPage slug={decoded} />
}
