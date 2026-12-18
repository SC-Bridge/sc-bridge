import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useCrafting, useMining } from '../../hooks/useAPI'
import { renderUrl } from '../../lib/renders'
import RenderViewer from '../../components/RenderViewer'
import Breadcrumb from '../../ui/Breadcrumb'
import DetailLayout from '../../ui/DetailLayout'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import FactList from '../../ui/FactList'
import LinkButton from '../../ui/LinkButton'
import LinkList from '../../ui/LinkList'
import LoadingState from '../../ui/LoadingState'
import Tabs from '../../ui/Tabs'
import QualitySim from './QualitySim'
import {
  acquisitionRows, blueprintName, blueprintNumbers, blueprintSummary, categoryLabel, categoryOf,
  elementIndex, materialRows, placeRows, resourceLabel, sharedPlaceRows,
} from './blueprintFacts'

// One blueprint on DetailLayout (UX overhaul plan 24): what it makes and
// what it needs on one view. Each material links to its mining page, and the
// places to mine it link to theirs. The quality sim is the second tab.

const FIRST_ROWS = 5

function Section({ id, title, children }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="font-wide text-lg font-semibold text-ink">{title}</h2>
      {children}
    </section>
  )
}

const fmt = (n) => (Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 1 }) : null)
const withUnit = (n, unit) => (fmt(n) === null ? null : `${fmt(n)} ${unit}`)

// Facts about the item a blueprint makes that are not key numbers.
function itemFacts(bp) {
  const s = bp.base_stats || {}
  if (bp.type === 'weapons') {
    return [
      { label: 'Damage per shot', value: fmt(s.damage) },
      { label: 'Damage type', value: s.damage_type },
      { label: 'Fire modes', value: s.fire_modes },
      { label: 'Projectile speed', value: withUnit(s.projectile_speed, 'm/s') },
      { label: 'Magazine', value: withUnit(s.ammo_capacity, 'rounds') },
    ]
  }
  if (bp.type === 'armour') {
    const temp = Number.isFinite(s.temperature_min) && Number.isFinite(s.temperature_max)
      ? `${fmt(s.temperature_min)} to ${fmt(s.temperature_max)} °C`
      : null
    return [
      { label: 'Weight class', value: s.armour_weight },
      { label: 'Temperature range', value: temp },
    ]
  }
  if (bp.type === 'ammo' && s.item_name) return [{ label: 'Fits', value: s.item_name }]
  return []
}

function HowToGet({ bp }) {
  const missions = acquisitionRows(bp)
  if (missions.length > 0) return <LinkList label="Missions" items={missions} initial={FIRST_ROWS} />
  if (bp.is_default) return <p className="text-base text-ink">Known from the start: no blueprint needed.</p>
  return <p className="text-base text-ink-muted">Not obtainable yet: the game gives no source for this blueprint.</p>
}

function Materials({ bp, resourceLocations, mining }) {
  const idx = mining ? elementIndex(mining.elements) : null
  const materials = materialRows(bp.slots, idx)
  const names = [...new Set((bp.slots || []).map((s) => s.resource_name).filter(Boolean))]
  const places = names
    .map((name) => ({ name, rows: placeRows(resourceLocations?.[name], mining?.locations) }))
    .filter((p) => p.rows.length > 0)
  const shared = sharedPlaceRows(bp.slots, resourceLocations, mining?.locations)

  return (
    <div className="grid gap-10 lg:grid-cols-2 lg:items-start">
      <Section id="bp-needs" title="What it needs">
        {materials.length > 0
          ? <LinkList label="Materials" items={materials} />
          : <p className="text-base text-ink-muted">The game lists no materials for this blueprint.</p>}
      </Section>
      {(places.length > 0 || shared.length > 0) && (
        <Section id="bp-mine" title="Where to mine it">
          {shared.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-base font-semibold text-ink">Places with several materials</h3>
              <LinkList label="Places with several materials" items={shared} initial={FIRST_ROWS} />
            </div>
          )}
          {places.map(({ name, rows }) => {
            const label = resourceLabel(name)
            return (
              <div key={name} className="space-y-3">
                <h3 className="text-base font-semibold text-ink">{label}</h3>
                <LinkList label={`Places to mine ${label}`} items={rows} initial={FIRST_ROWS} />
              </div>
            )
          })}
        </Section>
      )}
    </div>
  )
}

export default function BlueprintDetail() {
  const { id } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const crafting = useCrafting()
  const mining = useMining()
  const [viewerOpen, setViewerOpen] = useState(() => searchParams.has('render'))

  if (crafting.loading) return <LoadingState shape="detail" label="Loading blueprint" />
  if (crafting.error) {
    return <ErrorState title="This blueprint didn't load" description="Check your connection, then try again." onRetry={crafting.refetch} />
  }

  const bp = crafting.data?.blueprints?.find((b) => String(b.id) === id)
  if (!bp) {
    return (
      <EmptyState
        title="Blueprint not found"
        description="There is no blueprint at this address. It may have been removed from the game."
        action={<LinkButton to="/crafting">All blueprints</LinkButton>}
      />
    )
  }

  const name = blueprintName(bp)
  const category = categoryOf(bp)
  const numbers = blueprintNumbers(bp)
  const facts = itemFacts(bp).filter((f) => f.value != null && f.value !== '')
  const tab = searchParams.get('tab') === 'quality' ? 'quality' : 'materials'
  const buildId = Number.parseInt(searchParams.get('build'), 10)

  function setTab(next) {
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev)
      if (next === 'quality') p.set('tab', 'quality')
      else {
        p.delete('tab')
        p.delete('build')
      }
      return p
    })
  }

  const crumbs = [
    { label: 'Crafting', to: '/crafting' },
    ...(categoryLabel(category) ? [{ label: categoryLabel(category), to: `/crafting?type=${category}` }] : []),
    { label: name },
  ]

  const tabs = [
    {
      id: 'materials',
      label: 'Materials',
      content: <Materials bp={bp} resourceLocations={crafting.data.resource_locations} mining={mining.data} />,
    },
    {
      id: 'quality',
      label: 'Quality sim',
      content: <QualitySim blueprint={bp} initialBuildId={Number.isFinite(buildId) ? buildId : null} />,
    },
  ]

  return (
    <div className="space-y-10">
      <Breadcrumb items={crumbs} />

      <section aria-label="Blueprint summary">
        <DetailLayout
          src={renderUrl(bp.render, 2048)}
          name={name}
          maker={blueprintSummary(bp)}
          numbers={numbers}
          fit="contain"
          onOpen={bp.render && bp.render_item_key ? () => setViewerOpen(true) : undefined}
          openLabel="Open large view"
        >
          {numbers.some((n) => n.value.includes('–')) && (
            <p className="text-base text-ink-muted">A range runs from the base item to the best quality you can craft.</p>
          )}
        </DetailLayout>
      </section>

      <div className="grid gap-10 lg:grid-cols-2 lg:items-start">
        <Section id="bp-get" title="How to get it">
          <HowToGet bp={bp} />
        </Section>
        {facts.length > 0 && (
          <Section id="bp-item" title="The item it makes">
            <FactList items={facts} />
          </Section>
        )}
      </div>

      <Tabs label="Blueprint" tabs={tabs} value={tab} onChange={setTab} />

      {viewerOpen && bp.render_item_key && (
        <RenderViewer
          kind={bp.render_variants_kind}
          itemKey={bp.render_item_key}
          initialVariant={bp.render_variant ?? ''}
          title={name}
          onClose={() => setViewerOpen(false)}
        />
      )}
    </div>
  )
}
