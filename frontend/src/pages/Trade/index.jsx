// /trade on the Showroom kit (UX overhaul plan 34): commodity prices at trade
// terminals. Each commodity is a row with its best buy and best sell; it opens
// (?commodity=slug) a table of its prices at every place: a dialog, a sheet on
// phones. Search ?q, category ?cat, place ?loc, buy or sell ?trade and
// commodities with no price ?unpriced=1 are kept in the address; the old
// page's ?q, ?cat, ?loc and ?trade links keep working.
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAPI } from '../../hooks/useAPI'
import useAddressFilters from '../../hooks/useAddressFilters'
import PageHeader from '../../ui/PageHeader'
import SearchField from '../../ui/SearchField'
import FilterBar from '../../ui/FilterBar'
import Select from '../../ui/Select'
import Checkbox from '../../ui/Checkbox'
import Button from '../../ui/Button'
import LinkList from '../../ui/LinkList'
import Dialog from '../../ui/Dialog'
import DataTable from '../../ui/DataTable'
import KeyNumbers from '../../ui/KeyNumbers'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import { focusRing } from '../../ui/focusRing'
import {
  DEFAULTS, TRADE_OPTIONS, commodityRows, filterTrade, tradeFilterOptions, listItem, commodityLink, priceTableRows, priceText,
} from './tradeList'

const DESCRIPTION = 'Commodity prices at trade terminals: where to buy cheapest and where to sell for most. Open a commodity to compare every place.'
const COLUMNS = [
  { key: 'place', label: 'Place' },
  { key: 'shop', label: 'Terminal' },
  { key: 'buy', label: 'Buy', align: 'right' },
  { key: 'sell', label: 'Sell', align: 'right' },
  { key: 'stock', label: 'Stock', align: 'right' },
  { key: 'max', label: 'Most stock', align: 'right' },
]
const link = `rounded text-accent underline-offset-4 hover:underline ${focusRing}`
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`

function CommodityDialog({ row, onClose }) {
  const facts = [row.categoryLabel, row.type, row.raw ? 'Raw' : null, row.scu ? `${row.scu} SCU a unit` : null]
    .filter(Boolean).join('. ')
  const best = [
    row.bestBuy && { label: 'Best buy', value: priceText(row.bestBuy.price), unit: `at ${row.bestBuy.place}` },
    row.bestSell && { label: 'Best sell', value: priceText(row.bestSell.price), unit: `at ${row.bestSell.place}` },
  ].filter(Boolean)
  const rows = priceTableRows(row).map((r) => ({
    ...r,
    place: r.placeTo ? <Link to={r.placeTo} className={link}>{r.placeName}</Link> : r.placeName,
  }))
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }} title={row.name} description={`${facts}.`} wide sheetOnPhone>
      {row.priced ? (
        <div className="space-y-5">
          <KeyNumbers items={best} />
          <p className="max-w-prose text-sm text-ink-muted">These are the game's starting prices and stock. In game they move with supply and demand.</p>
          <DataTable label={`${row.name} prices`} columns={COLUMNS} rows={rows} empty="No price" />
        </div>
      ) : (
        <EmptyState title="No known price" description="No trade terminal in the game data lists a price for this commodity yet." />
      )}
    </Dialog>
  )
}

export default function Trade() {
  const { data, loading, error, refetch } = useAPI('/gamedata/trade')
  const { values: f, set } = useAddressFilters(DEFAULTS)
  const [params] = useSearchParams()
  const navigate = useNavigate()

  let body
  let dialog = null
  if (error && !data) {
    console.error('[trade] prices failed to load', error)
    body = <ErrorState title="Commodity prices didn't load" description="Check your connection, then try again." onRetry={refetch} />
  } else if (loading || !data) {
    body = <LoadingState label="Loading prices" />
  } else {
    const rows = commodityRows(data)
    const list = filterTrade(rows, f)
    const unpriced = rows.filter((r) => !r.priced).length
    const { categories, places } = tradeFilterOptions(rows, data.locations)
    const cat = categories.some((c) => c.value === f.cat) ? f.cat : 'all'
    const loc = places.some((p) => p.value === f.loc) ? f.loc : 'all'
    const trade = TRADE_OPTIONS.some((t) => t.value === f.trade) ? f.trade : 'all'
    const activeCount = [cat, loc, trade].filter((v) => v !== 'all').length
    const clear = () => set({ q: '', cat: '', loc: '', trade: '' })

    if (f.commodity) {
      const open = rows.find((r) => r.slug === f.commodity)
      if (open) dialog = <CommodityDialog row={open} onClose={() => navigate(commodityLink(params, null))} />
      else console.warn('[trade] no commodity', f.commodity)
    }

    const filters = (
      <>
        <Select label="Category" value={cat} onChange={(v) => set({ cat: v })} options={categories} />
        <Select label="Place" value={loc} onChange={(v) => set({ loc: v })} options={places} />
        <Select label="Trade" value={trade} onChange={(v) => set({ trade: v })} options={TRADE_OPTIONS} />
      </>
    )
    body = (
      <div className="space-y-5">
        <div className="space-y-4">
          <SearchField label="Search commodities" value={f.q} onChange={(v) => set({ q: v }, { replace: true })} className="w-full sm:max-w-sm" />
          <FilterBar filters={filters} activeCount={activeCount} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <p className="text-sm text-ink-muted" aria-live="polite">{plural(list.length, 'commodity', 'commodities')}</p>
          {unpriced > 0 && (
            <Checkbox
              label={`Show the ${plural(unpriced, 'commodity', 'commodities')} with no known price`}
              checked={f.unpriced === '1'}
              onChange={(on) => set({ unpriced: on ? '1' : '' })}
            />
          )}
        </div>
        {list.length === 0 ? (
          <EmptyState
            title="No commodity matches"
            description="Try a different search, or clear the filters to see every commodity with a price."
            action={<Button variant="secondary" onClick={clear}>Clear filters</Button>}
          />
        ) : (
          <LinkList label="Commodities" items={list.map((r) => listItem(r, commodityLink(params, r.slug)))} />
        )}
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <PageHeader title="Trade" description={DESCRIPTION} />
      {body}
      {dialog}
    </div>
  )
}
