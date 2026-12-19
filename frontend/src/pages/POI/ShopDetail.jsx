// /poi/shop/:slug on the Showroom kit (UX overhaul plan 30): one shop's stock
// and prices, each item linked to its item page when it has one. Search (?q)
// and kind (?cat, the old address's name) are kept in the address. The slug
// may be the shop's slug or its name, as older addresses used.
import { useAPI, useLootLocationDetail } from '../../hooks/useAPI'
import { friendlyShopName } from '../../lib/shopNames'
import Breadcrumb from '../../ui/Breadcrumb'
import PageHeader from '../../ui/PageHeader'
import SearchField from '../../ui/SearchField'
import Select from '../../ui/Select'
import Button from '../../ui/Button'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import LinkButton from '../../ui/LinkButton'
import ItemRows from './ItemRows'
import useAddressFilters from '../../hooks/useAddressFilters'
import { shopPageStock } from './locationFacts'
import { shopTypeLabel, plural } from './locationsList'

const DEFAULTS = { q: '', cat: 'all' }
const price = (v) => (v != null ? `${v.toLocaleString()} aUEC` : null)

export default function ShopDetail({ slug }) {
  const { data, loading, error, refetch } = useLootLocationDetail('shop', slug)
  const shops = useAPI('/gamedata/shops')
  const { values: f, set } = useAddressFilters(DEFAULTS)

  const shop = (shops.data || []).find((s) => s.slug === slug || s.name === slug) || null
  const name = shop?.display_name || shop?.name || friendlyShopName(slug)
  const at = shop?.location_name && !shop.location_name.includes('(Removed)') ? ` at ${shop.location_name}` : ''
  const description = shop ? `${shopTypeLabel(shop.shop_type)} shop${at}.` : null
  const crumbs = [{ label: 'Locations', to: '/poi' }, { label: 'Shops', to: '/poi?section=shops' }, { label: name }]

  let body
  if (error) {
    console.error('[shop] stock failed to load', slug, error)
    body = <ErrorState title="This shop's stock didn't load" description="Try again in a moment." onRetry={refetch} />
  } else if (loading || !data) {
    body = <LoadingState label="Loading stock" />
  } else {
    const all = shopPageStock(data.items)
    const { rows } = shopPageStock(data.items, { q: f.q, kind: f.cat })
    if (all.rows.length === 0) {
      body = (
        <EmptyState
          title="Nothing listed"
          description="The game data lists no priced stock for this shop."
          action={<LinkButton to="/poi?section=shops">Browse shops</LinkButton>}
        />
      )
    } else {
      body = (
        <div className="space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <SearchField
              label="Search this shop"
              value={f.q}
              onChange={(v) => set({ q: v }, { replace: true })}
              className="w-full sm:max-w-sm"
            />
            <Select
              label="Kind"
              value={f.cat}
              onChange={(v) => set({ cat: v })}
              options={[{ value: 'all', label: 'Any kind' }, ...all.kinds]}
            />
          </div>
          <p className="text-sm text-ink-muted" aria-live="polite">
            {rows.length === all.rows.length ? plural(rows.length, 'item') : `${rows.length.toLocaleString()} of ${plural(all.rows.length, 'item')}`}
          </p>
          {rows.length === 0 ? (
            <EmptyState
              title="No item matches"
              description="Nothing in this shop matches the search and kind."
              action={<Button variant="secondary" onClick={() => set({ q: null, cat: null })}>Clear filters</Button>}
            />
          ) : (
            <div className="rounded-xl border border-line bg-surface-card px-4">
              <ItemRows
                label={`What ${name} stocks`}
                rows={rows.map((r) => ({ ...r, values: [{ label: 'Buy', value: price(r.buy) }, { label: 'Sell', value: price(r.sell) }] }))}
              />
            </div>
          )}
        </div>
      )
    }
  }

  return (
    <div className="space-y-8">
      <Breadcrumb items={crumbs} />
      <PageHeader title={name} description={description} />
      {body}
    </div>
  )
}
