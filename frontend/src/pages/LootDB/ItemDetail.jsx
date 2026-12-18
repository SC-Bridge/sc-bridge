import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Bookmark, BookmarkPlus } from 'lucide-react'
import {
  useLootItem, useLootCollection, useLootWishlist, useLootCrafted, useLootSavedBuilds,
  toggleLootWishlist, setLootCollectionQuantity, updateBlueprintBuild,
} from '../../hooks/useAPI'
import { useSession } from '../../lib/auth-client'
import { effectiveCategory, humanizeRawDisplayName } from '../../lib/lootDisplay'
import { renderUrl } from '../../lib/renders'
import RenderViewer from '../../components/RenderViewer'
import Breadcrumb from '../../ui/Breadcrumb'
import DetailLayout from '../../ui/DetailLayout'
import FactList from '../../ui/FactList'
import LinkList from '../../ui/LinkList'
import LinkButton from '../../ui/LinkButton'
import Button from '../../ui/Button'
import Stepper from '../../ui/Stepper'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { focusRing } from '../../ui/focusRing'
import { applyBuildMultipliers } from './lootHelpers'
import { CATEGORY_NAMES, CATEGORY_ONE } from './itemFinder'
import {
  detailNumbers, statGroups, effectRows, placeRows, npcRows, shopRows, missionRows, blueprintRows, describe,
} from './detailFacts'
import ReportPriceDialog from './ReportPriceDialog'

// One detail page for every item (UX overhaul plan 22), on the same layout as
// ships: the render, name, maker and key numbers, then its stats, who sells
// it, where it drops and what makes it, each a link to its own page. A saved
// build (?build=) shows here too, with its tuned numbers.

const FIRST_ROWS = 5

function Section({ id, title, action, children }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={id} className="font-wide text-lg font-semibold text-ink">{title}</h2>
        {action}
      </div>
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

export default function ItemDetail() {
  const { uuid } = useParams()
  const [params] = useSearchParams()
  const { data: session } = useSession()
  const signedIn = !!session?.user

  const item = useLootItem(uuid)
  const collection = useLootCollection(signedIn)
  const wishlist = useLootWishlist(signedIn)
  const crafted = useLootCrafted(signedIn)
  const savedBuilds = useLootSavedBuilds(signedIn)

  const [viewerOpen, setViewerOpen] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [actionError, setActionError] = useState(null)

  if (item.loading) return <LoadingState shape="detail" label="Loading item" />
  if ((item.error && item.errorStatus === 404) || (!item.error && !item.data)) {
    return (
      <EmptyState
        title="Item not found"
        description="There is no item at this address. It may have been renamed or removed from the game."
        action={<LinkButton to="/loot">All items</LinkButton>}
      />
    )
  }
  if (item.error) {
    return <ErrorState title="Couldn't load this item" description="Check your connection, then try again." onRetry={item.refetch} />
  }

  const data = item.data
  const buildId = params.get('build')
  const build = buildId ? (savedBuilds.data?.[uuid] || []).find((b) => String(b.id) === buildId) ?? null : null
  const baseName = humanizeRawDisplayName(data.name)
  const name = build ? build.name : baseName
  const category = effectiveCategory(data)
  const det = build ? applyBuildMultipliers(data.item_details || {}, build.multipliers) : data.item_details || {}

  const numbers = detailNumbers(data, det)
  const groups = statGroups(data, det)
  const effects = effectRows(det.effects)
  const description = describe(det.description || data.description)
  const kind = [
    CATEGORY_ONE[category],
    data.rarity && data.rarity !== 'N/A' ? data.rarity : null,
    det.size != null ? `size ${det.size}` : null,
    det.grade ? `grade ${det.grade}` : null,
  ].filter(Boolean).join(', ')

  const locations = data.locations || {}
  const shops = shopRows(locations.shops)
  const places = placeRows(locations.containers)
  const npcs = npcRows(locations.npcs)
  const missions = missionRows(locations.contracts)
  const blueprints = blueprintRows(data.blueprints, baseName)

  const wishlisted = (wishlist.data || []).some((w) => w.uuid === uuid)
  const collectedQty = (collection.data || []).find((c) => c.loot_uuid === uuid)?.quantity ?? 0
  const craftedQty = crafted.data?.[uuid] ?? 0
  const canOpen = Boolean(data.render && data.render_variants_kind && data.render_item_key)

  async function act(run, refetch, message) {
    setActionError(null)
    try {
      await run()
      refetch()
    } catch {
      setActionError(message)
    }
  }

  const crumbs = [
    { label: 'Item Finder', to: '/loot' },
    ...(CATEGORY_NAMES[category] ? [{ label: CATEGORY_NAMES[category], to: `/loot?category=${category}` }] : []),
    { label: name },
  ]

  return (
    <div className="space-y-10">
      <Breadcrumb items={crumbs} />

      <section aria-label="Item summary">
        <DetailLayout
          src={renderUrl(data.render, 2048)}
          name={name}
          maker={build ? `Your build of ${baseName}` : data.manufacturer_name}
          numbers={numbers}
          fit="contain"
          onOpen={canOpen ? () => setViewerOpen(true) : undefined}
          openLabel="Open large view"
        >
          {kind && <p className="text-base text-ink-muted">{kind}</p>}
          {description && <p className="max-w-prose whitespace-pre-line text-base text-ink">{description}</p>}

          {signedIn && !build && (
            <div className="flex flex-wrap items-center gap-4">
              <Button
                variant="secondary"
                aria-pressed={wishlisted}
                onClick={() => act(() => toggleLootWishlist(uuid, wishlisted), wishlist.refetch, "Your wishlist didn't update. Try again.")}
              >
                {wishlisted ? <Bookmark aria-hidden="true" className="h-5 w-5" /> : <BookmarkPlus aria-hidden="true" className="h-5 w-5" />}
                {wishlisted ? 'On your wishlist' : 'Add to wishlist'}
              </Button>
              <Stepper
                label={`Collected, ${name}`}
                visibleLabel="Collected"
                value={collectedQty}
                onChange={(q) => act(() => setLootCollectionQuantity(uuid, Math.max(0, q)), collection.refetch, "Your collection didn't update. Try again.")}
              />
            </div>
          )}
          {signedIn && !build && craftedQty > 0 && <p className="text-base text-ink">You have crafted {craftedQty}.</p>}

          {build && (
            <div className="flex flex-wrap items-center gap-4">
              {signedIn && (
                <Stepper
                  label={`Made, ${build.name}`}
                  visibleLabel="Made"
                  value={build.crafted ?? 0}
                  onChange={(q) => act(() => updateBlueprintBuild(build.id, { craftedQuantity: Math.max(0, q) }), savedBuilds.refetch, "Your build count didn't update. Try again.")}
                />
              )}
              {build.blueprintId != null && (
                <LinkButton to={`/crafting/${build.blueprintId}?tab=quality&build=${build.id}`}>Open in Quality Sim</LinkButton>
              )}
            </div>
          )}

          {actionError && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-card p-4">
              <p className="text-base text-ink">{actionError}</p>
              <Button variant="quiet" onClick={() => setActionError(null)}>Dismiss</Button>
            </div>
          )}
        </DetailLayout>
      </section>

      <div className="grid gap-10 lg:grid-cols-2 lg:items-start">
        {(groups.length > 0 || effects.length > 0 || det.magazine_name) && (
          <Section id="item-stats" title="Stats">
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {groups.map((g) => <FactList key={g.title} title={g.title} items={g.items} />)}
              <FactList title="Effects" items={effects} />
              {det.magazine_name && (
                <FactList
                  title="Ammunition"
                  items={[{
                    label: 'Magazine',
                    value: det.magazine_loot_uuid ? (
                      <Link to={`/loot/${det.magazine_loot_uuid}/detail`} className={`rounded text-ink underline hover:no-underline ${focusRing}`}>
                        {det.magazine_name}
                      </Link>
                    ) : det.magazine_name,
                  }, { label: 'Rounds', value: det.magazine_size }]}
                />
              )}
            </div>
          </Section>
        )}

        {!build && (
          <Section
            id="item-shops"
            title="Where to buy"
            action={signedIn ? (
              <Button variant="secondary" onClick={() => setReporting(true)}>Report a price</Button>
            ) : (
              <LinkButton to="/login" variant="quiet">Sign in to report a price</LinkButton>
            )}
          >
            {shops.length > 0 ? (
              <LinkList label="Shops" items={shops} initial={FIRST_ROWS * 2} />
            ) : (
              <p className="text-base text-ink-muted">No shop is known to sell this. If you have seen it for sale, report the price.</p>
            )}
          </Section>
        )}

        {!build && (places.length > 0 || npcs.length > 0 || missions.length > 0) && (
          <Section id="item-drops" title="Where it drops">
            <SubList title="Places" label="Places" items={places} />
            <SubList title="NPCs who carry it" label="NPCs" items={npcs} />
            <SubList title="Mission rewards" label="Missions" items={missions} />
          </Section>
        )}

        {blueprints.length > 0 && (
          <Section id="item-crafting" title="Crafting">
            <LinkList label="Blueprints" items={blueprints} />
          </Section>
        )}
      </div>

      {viewerOpen && (
        <RenderViewer
          kind={data.render_variants_kind}
          itemKey={data.render_item_key}
          initialVariant={data.render_variant ?? ''}
          title={name}
          onClose={() => setViewerOpen(false)}
        />
      )}
      {signedIn && (
        <ReportPriceDialog
          uuid={uuid}
          itemName={baseName}
          open={reporting}
          onOpenChange={setReporting}
          onSent={item.refetch}
        />
      )}
    </div>
  )
}
