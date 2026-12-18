// /poi/at/:parentSlug on the Showroom kit (UX overhaul plan 30): every place
// inside a location, which its page's Nearby list stops at 12. Search (?q) and
// "only places with something recorded" (?active=1) are kept in the address.
import { useParams } from 'react-router-dom'
import { usePOIChildren } from '../../hooks/useAPI'
import Breadcrumb from '../../ui/Breadcrumb'
import PageHeader from '../../ui/PageHeader'
import SearchField from '../../ui/SearchField'
import Checkbox from '../../ui/Checkbox'
import LinkList from '../../ui/LinkList'
import Button from '../../ui/Button'
import LinkButton from '../../ui/LinkButton'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import useAddressFilters from '../../hooks/useAddressFilters'
import { placeLinks } from './locationFacts'
import { plural } from './locationsList'

const DEFAULTS = { q: '', active: '' }

export default function LocationChildren() {
  const { parentSlug } = useParams()
  const slug = parentSlug ? decodeURIComponent(parentSlug) : ''
  const { data, loading, error, refetch } = usePOIChildren(slug)
  const { values: f, set } = useAddressFilters(DEFAULTS)

  if (error) {
    console.error('[location] places inside failed to load', slug, error)
    return <ErrorState title="These places didn't load" description="Try again in a moment." onRetry={refetch} />
  }
  if (loading) return <LoadingState label="Loading places" />
  if (!data?.parent) {
    return (
      <EmptyState
        title="No such location"
        description="The address doesn't match a location in the game data."
        action={<LinkButton to="/poi">Browse locations</LinkButton>}
      />
    )
  }

  const { parent } = data
  const all = data.children || []
  const needle = f.q.trim().toLowerCase()
  const shown = all.filter((c) => (f.active !== '1' || c.has_activity) && (!needle || c.name?.toLowerCase().includes(needle)))
  const activeCount = all.filter((c) => c.has_activity).length
  const title = `Places inside ${parent.name}`
  const crumbs = [
    { label: 'Locations', to: '/poi' },
    { label: parent.name, to: `/poi/${encodeURIComponent(parent.slug)}` },
    { label: 'Places inside' },
  ]

  return (
    <div className="space-y-8">
      <Breadcrumb items={crumbs} />
      <PageHeader
        title={title}
        description={`${plural(all.length, 'place')}, ${activeCount.toLocaleString()} with shops, missions or loot recorded.`}
      />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <SearchField
          label="Search places"
          value={f.q}
          onChange={(v) => set({ q: v }, { replace: true })}
          className="w-full sm:max-w-sm"
        />
        <Checkbox
          label="Only places with shops, missions or loot"
          checked={f.active === '1'}
          onChange={(on) => set({ active: on ? '1' : null })}
        />
      </div>
      {shown.length === 0 ? (
        <EmptyState
          title="No place matches"
          description="Nothing here matches the search and filter."
          action={<Button variant="secondary" onClick={() => set({ q: null, active: null })}>Clear filters</Button>}
        />
      ) : (
        <LinkList label={title} items={placeLinks(shown)} />
      )}
    </div>
  )
}
