import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useLootSet, useLootCollection, setLootCollectionQuantity } from '../hooks/useAPI'
import { useSession } from '../lib/auth-client'
import { renderUrl } from '../lib/renders'
import RenderViewer from '../components/RenderViewer'
import Breadcrumb from '../ui/Breadcrumb'
import DetailLayout from '../ui/DetailLayout'
import LinkList from '../ui/LinkList'
import LinkButton from '../ui/LinkButton'
import Button from '../ui/Button'
import Stepper from '../ui/Stepper'
import EmptyState from '../ui/EmptyState'
import ErrorState from '../ui/ErrorState'
import LoadingState from '../ui/LoadingState'
import {
  orderPieces, pieceKind, setNumbers, pieceRows, setPlaceRows, setNpcRows, setShopRows, setMissionRows,
} from './LootDB/setFacts'

// An armour set as a Showroom page (UX overhaul plan 23): the whole set worn
// on one stage, the resistance each piece gives, and every piece one click
// from its own detail page. Where the set can be found is merged across its
// pieces, so the places that drop the most of it come first.

const FIRST_ROWS = 5

function Section({ id, title, children }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="font-wide text-lg font-semibold text-ink">{title}</h2>
      {children}
    </section>
  )
}

function SubList({ title, label, items }) {
  if (items.length === 0) return null
  return (
    <div className="space-y-3">
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      <LinkList label={label} items={items} initial={FIRST_ROWS} />
    </div>
  )
}

export default function ArmorSetDetail() {
  const { setSlug } = useParams()
  const [searchParams] = useSearchParams()
  const { data: session } = useSession()
  const signedIn = !!session?.user

  const set = useLootSet(setSlug)
  const collection = useLootCollection(signedIn)

  // A link with ?render=<variant> opens the large view with that variant selected.
  const [viewerOpen, setViewerOpen] = useState(() => searchParams.has('render'))
  const [actionError, setActionError] = useState(null)

  if (set.loading) return <LoadingState shape="detail" label="Loading armour set" />
  if ((set.error && set.errorStatus === 404) || (!set.error && !set.data)) {
    return (
      <EmptyState
        title="Set not found"
        description="There is no armour set at this address. It may have been renamed or removed from the game."
        action={<LinkButton to="/loot?category=armour">All armour</LinkButton>}
      />
    )
  }
  if (set.error) {
    return <ErrorState title="Couldn't load this set" description="Check your connection, then try again." onRetry={set.refetch} />
  }

  const { setName, manufacturer, render: setRender, render_item_key: renderItemKey } = set.data
  const pieces = orderPieces(set.data.pieces)
  const count = pieces.length

  const places = setPlaceRows(pieces)
  const npcs = setNpcRows(pieces)
  const shops = setShopRows(pieces)
  const missions = setMissionRows(set.data.awardingContracts, pieces)

  const collected = new Map((collection.data || []).map((c) => [c.loot_uuid, c.quantity]))
  const owned = pieces.filter((p) => (collected.get(p.uuid) ?? 0) > 0).length

  async function setQuantity(uuid, quantity) {
    setActionError(null)
    try {
      await setLootCollectionQuantity(uuid, Math.max(0, quantity))
      collection.refetch()
    } catch {
      setActionError("Your collection didn't update. Try again.")
    }
  }

  const crumbs = [
    { label: 'Item Finder', to: '/loot' },
    { label: 'Armour', to: '/loot?category=armour' },
    { label: setName },
  ]

  return (
    <div className="space-y-10">
      <Breadcrumb items={crumbs} />

      <section aria-label="Set summary">
        <DetailLayout
          src={renderUrl(setRender, 2048)}
          name={setName}
          maker={manufacturer}
          numbers={setNumbers(pieces)}
          fit="contain"
          onOpen={setRender && renderItemKey ? () => setViewerOpen(true) : undefined}
          openLabel="Open large view"
        >
          <p className="text-base text-ink-muted">
            {`Armour set, ${count} ${count === 1 ? 'piece' : 'pieces'}.`}
            {setNumbers(pieces).length > 0 ? ' Resistances are for each piece.' : ''}
          </p>
          {signedIn && <p className="text-base text-ink">{`You have ${owned} of ${count} ${count === 1 ? 'piece' : 'pieces'}.`}</p>}
        </DetailLayout>
      </section>

      <div className="grid gap-10 lg:grid-cols-2 lg:items-start">
        <Section id="set-pieces" title="Pieces">
          <LinkList label="Pieces" items={pieceRows(pieces)} />
          {signedIn && (
            <div className="space-y-3">
              <h3 className="text-base font-semibold text-ink">Your collection</h3>
              <ul className="divide-y divide-line rounded-xl border border-line bg-surface-card">
                {pieces.map((p) => (
                  <li key={p.uuid} className="flex items-center justify-between gap-4 px-4 py-2">
                    <span aria-hidden="true" className="text-base text-ink">{pieceKind(p)}</span>
                    <Stepper
                      label={`Collected, ${p.name}`}
                      value={collected.get(p.uuid) ?? 0}
                      onChange={(q) => setQuantity(p.uuid, q)}
                    />
                  </li>
                ))}
              </ul>
              {actionError && (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-card p-4">
                  <p className="text-base text-ink">{actionError}</p>
                  <Button variant="quiet" onClick={() => setActionError(null)}>Dismiss</Button>
                </div>
              )}
            </div>
          )}
        </Section>

        {(places.length > 0 || npcs.length > 0 || shops.length > 0 || missions.length > 0) && (
          <Section id="set-find" title="Where to find it">
            <SubList title="Places" label="Places" items={places} />
            <SubList title="NPCs who carry it" label="NPCs" items={npcs} />
            <SubList title="Sold in shops" label="Shops" items={shops} />
            <SubList title="Mission rewards" label="Missions" items={missions} />
          </Section>
        )}
      </div>

      {viewerOpen && renderItemKey && (
        <RenderViewer
          kind="armour_set"
          itemKey={renderItemKey}
          title={setName}
          onClose={() => setViewerOpen(false)}
        />
      )}
    </div>
  )
}
