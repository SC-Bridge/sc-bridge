// /careers on the Showroom kit (UX overhaul plan 38): ship careers and roles.
// Kit Tabs in ?tab (careers, the default, roles); a tab switch keeps only the
// search. Each career or role is a LinkList row to ?career=slug or
// ?tab=roles&role=slug, which shows its ships as tiles linking to
// /ships/:slug, 48 a page (?page). ?search finds careers or roles by name or
// by a ship in them, and the ships of the chosen one. The old "Missions"
// links are gone: ship careers are not mission types in the game data.
import { useSearchParams } from 'react-router-dom'
import { useAPI } from '../../hooks/useAPI'
import useAddressFilters from '../../hooks/useAddressFilters'
import PageHeader from '../../ui/PageHeader'
import Breadcrumb from '../../ui/Breadcrumb'
import Tabs from '../../ui/Tabs'
import SearchField from '../../ui/SearchField'
import LinkList from '../../ui/LinkList'
import Tile from '../../ui/Tile'
import Pagination from '../../ui/Pagination'
import Button from '../../ui/Button'
import LinkButton from '../../ui/LinkButton'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import { groupRows, findGroup, shipTiles, shipCount } from './careersList'

const PAGE_SIZE = 48
const DEFAULTS = { tab: 'careers', search: '', career: '', role: '', page: '' }
const TABS = [{ id: 'careers', label: 'Careers' }, { id: 'roles', label: 'Roles' }]
const NOUN = { careers: ['career', 'careers'], roles: ['role', 'roles'] }
const DESCRIPTION = 'The careers and roles the game gives each ship. Choose one to see the ships made for it.'
const plural = (n, [one, many]) => `${n.toLocaleString()} ${n === 1 ? one : many}`

function GroupList({ data, kind, search, onSearch }) {
  const rows = groupRows(data, kind, search)
  const noun = NOUN[kind]
  return (
    <div className="space-y-5 pt-5">
      <SearchField label={`Search ${noun[1]} and ships`} value={search} onChange={onSearch} className="w-full sm:max-w-sm" />
      <p className="text-sm text-ink-muted" aria-live="polite">{plural(rows.length, noun)}</p>
      {rows.length ? (
        <LinkList label={kind === 'roles' ? 'Roles' : 'Careers'} items={rows.map((r) => r.item)} />
      ) : (
        <EmptyState
          title={`No ${noun[0]} matches`}
          description="Try a different search: a career, a role or a ship's name."
          action={<Button variant="secondary" onClick={() => onSearch('')}>Clear the search</Button>}
        />
      )}
    </div>
  )
}

function Group({ group, search, page, onSearch, onPage }) {
  const all = shipTiles(group, '')
  const tiles = search ? shipTiles(group, search) : all
  const pageCount = Math.max(1, Math.ceil(tiles.length / PAGE_SIZE))
  const current = Math.min(Math.max(1, page), pageCount)
  const shown = tiles.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
  const count = tiles.length === all.length ? shipCount(all.length) : `${tiles.length.toLocaleString()} of ${shipCount(all.length)}`
  return (
    <div className="space-y-5">
      <SearchField label="Search these ships" value={search} onChange={onSearch} className="w-full sm:max-w-sm" />
      <p className="text-sm text-ink-muted" aria-live="polite">{count}</p>
      {shown.length ? (
        <ul aria-label={`Ships for ${group.name}`} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map(({ key, ...t }) => <li key={key}><Tile fit="contain" className="h-full" {...t} /></li>)}
        </ul>
      ) : (
        <EmptyState
          title="No ship matches"
          description={`No ship for ${group.name} has that name.`}
          action={<Button variant="secondary" onClick={() => onSearch('')}>Clear the search</Button>}
        />
      )}
      {pageCount > 1 && <Pagination page={current} pageCount={pageCount} onChange={onPage} label="Ship pages" />}
    </div>
  )
}

export default function Careers() {
  const { data, loading, error, refetch } = useAPI('/gamedata/careers')
  const { values: f, set } = useAddressFilters(DEFAULTS)
  const [, setParams] = useSearchParams()
  const chosenKind = f.role ? 'roles' : f.career ? 'careers' : null
  const tab = chosenKind || (TABS.some((t) => t.id === f.tab) ? f.tab : 'careers')
  const home = tab === 'roles' ? '/careers?tab=roles' : '/careers'

  function changeTab(id) {
    const next = new URLSearchParams()
    if (id !== DEFAULTS.tab) next.set('tab', id)
    if (f.search) next.set('search', f.search)
    setParams(next)
  }
  const onSearch = (v) => set({ search: v, page: '' }, { replace: true })
  const onPage = (p) => { set({ page: String(p) }); window.scrollTo(0, 0) }

  if (error && !data) {
    console.error('[careers] failed to load', error)
    return (
      <div className="space-y-8">
        <PageHeader title="Careers and roles" description={DESCRIPTION} />
        <ErrorState title="Careers didn't load" description="Check your connection, then try again." onRetry={refetch} />
      </div>
    )
  }
  if (loading || !data) {
    return (
      <div className="space-y-8">
        <PageHeader title="Careers and roles" description={DESCRIPTION} />
        <LoadingState shape={chosenKind ? 'grid' : 'list'} label="Loading careers" />
      </div>
    )
  }

  if (chosenKind) {
    const group = findGroup(data, chosenKind, chosenKind === 'roles' ? f.role : f.career)
    const [one] = NOUN[chosenKind]
    if (!group) {
      return (
        <div className="space-y-8">
          <PageHeader title="Careers and roles" description={DESCRIPTION} />
          <EmptyState
            title={`No such ${one}`}
            description={`The game data has no ${one} with ships by that name.`}
            action={<LinkButton to={home}>{`See every ${one}`}</LinkButton>}
          />
        </div>
      )
    }
    return (
      <div className="space-y-6">
        <Breadcrumb items={[{ label: 'Careers and roles', to: home }, { label: group.name }]} />
        <PageHeader title={group.name} description={`The ships the game lists for the ${group.name} ${one}.`} />
        <Group group={group} search={f.search} page={Number(f.page) || 1} onSearch={onSearch} onPage={onPage} />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <PageHeader title="Careers and roles" description={DESCRIPTION} />
      <Tabs
        label="Careers and roles"
        value={tab}
        onChange={changeTab}
        tabs={TABS.map((t) => ({ ...t, content: t.id === tab ? <GroupList data={data} kind={t.id} search={f.search} onSearch={onSearch} /> : null }))}
      />
    </div>
  )
}
