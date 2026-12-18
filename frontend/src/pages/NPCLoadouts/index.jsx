// /npc-loadouts (UX overhaul plan 28): the factions, then what each of a
// faction's NPC types carries, each item linking to its detail page.
// Address: ?faction=code opens a faction, &loadout=name opens that loadout,
// &page=N is the page of loadouts.
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useNPCLoadouts, useNPCFactionLoadouts } from '../../hooks/useAPI'
import ItemImage from '../../components/ItemImage'
import PageHeader from '../../ui/PageHeader'
import Breadcrumb from '../../ui/Breadcrumb'
import SearchField from '../../ui/SearchField'
import LinkList from '../../ui/LinkList'
import Disclosure from '../../ui/Disclosure'
import Pagination from '../../ui/Pagination'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import { focusRing } from '../../ui/focusRing'
import { loadoutItems, loadoutTitle, factionRows, categoryLabel, plural } from './npcFacts'

const DESCRIPTION = 'What the NPCs of each faction wear and carry. Open an item to see its stats and where to find it.'

function FactionList({ factions }) {
  const [text, setText] = useState('')
  const rows = factionRows(factions, text)
  return (
    <div className="space-y-6">
      <PageHeader title="NPC loadouts" description={DESCRIPTION} />
      <SearchField label="Filter factions" value={text} onChange={setText} className="w-full sm:w-80" />
      {rows.length > 0
        ? <LinkList label="Factions" items={rows} />
        : <EmptyState title="No faction matches" description="Check the spelling, or clear the filter to see every faction." />}
    </div>
  )
}

function Gear({ loadout, title }) {
  const items = loadoutItems(loadout)
  if (items.length === 0) return <p className="text-base text-ink-muted">The game data lists no gear for this loadout.</p>
  return (
    <ul aria-label={`What ${title} carries`} className="divide-y divide-line">
      {items.map((item) => {
        const body = (
          <>
            <span className="block w-16 shrink-0">
              {item.render
                ? <ItemImage render={item.render} alt="" aspectRatio="thumbnail" className="!bg-transparent" />
                : <span aria-hidden="true" className="block h-12 w-16" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block break-words text-base ${item.to ? 'font-semibold text-ink' : 'text-ink'}`}>{item.name}</span>
              <span className="block text-sm text-ink-muted">{item.slot}</span>
            </span>
          </>
        )
        return (
          <li key={item.key}>
            {item.to ? (
              <Link to={item.to} className={`flex min-h-11 items-center gap-3 rounded-lg py-2 hover:bg-surface-raised ${focusRing}`}>{body}</Link>
            ) : (
              <div className="flex min-h-11 items-center gap-3 py-2">{body}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function FactionLoadouts({ code, factions, openLoadout, page, onPage }) {
  const { data, loading, error, refetch } = useNPCFactionLoadouts(code, page)
  const known = factions?.find((f) => f.code === code)
  const name = data?.faction?.name || known?.name || code
  const crumbs = <Breadcrumb items={[{ label: 'NPC loadouts', to: '/npc-loadouts' }, { label: name }]} />

  let body
  if (error) {
    if (typeof error === 'string' || error instanceof Error) console.error('[npc-loadouts] loadouts failed', error)
    body = <ErrorState title={`${name}'s loadouts didn't load`} description="Try again in a moment." onRetry={refetch} />
  } else if (loading || !data) {
    body = <LoadingState label="Loading loadouts" />
  } else if (!data.loadouts?.length) {
    body = (
      <EmptyState
        title="No loadouts for this faction"
        description="The game data lists no NPC loadouts here."
        action={<Link to="/npc-loadouts" className={`text-base font-semibold text-accent hover:underline ${focusRing}`}>See every faction</Link>}
      />
    )
  } else {
    body = (
      <div className="space-y-4">
        <Pagination page={page} pageCount={data.totalPages} onChange={onPage} label="Pages of loadouts" />
        <div className="space-y-2">
          {data.loadouts.map((loadout) => {
            const title = loadoutTitle(loadout.loadout_name)
            const count = loadoutItems(loadout).length
            const category = categoryLabel(loadout.category)
            return (
              <Disclosure
                key={loadout.id}
                summary={title}
                detail={[plural(count, 'item'), category?.toLowerCase()].filter(Boolean).join(', ')}
                defaultOpen={Boolean(openLoadout) && loadout.loadout_name?.toLowerCase() === openLoadout.toLowerCase()}
              >
                <Gear loadout={loadout} title={title} />
              </Disclosure>
            )
          })}
        </div>
        <Pagination page={page} pageCount={data.totalPages} onChange={onPage} label="Pages of loadouts, bottom" />
      </div>
    )
  }

  const total = data?.totalLoadouts ?? known?.loadout_count
  return (
    <div className="space-y-6">
      {crumbs}
      <PageHeader title={name} description={total != null ? plural(total, 'loadout') : undefined} />
      {body}
    </div>
  )
}

export default function NPCLoadouts() {
  const { data: factions, loading, error, refetch } = useNPCLoadouts()
  const [params, setParams] = useSearchParams()
  const code = params.get('faction')
  const page = Math.max(1, parseInt(params.get('page') || '1', 10) || 1)

  function goToPage(next) {
    setParams((prev) => {
      const p = new URLSearchParams(prev)
      if (next > 1) p.set('page', String(next))
      else p.delete('page')
      p.delete('loadout')
      return p
    })
    window.scrollTo?.({ top: 0 })
  }

  if (code) {
    return <FactionLoadouts code={code} factions={factions} openLoadout={params.get('loadout')} page={page} onPage={goToPage} />
  }
  if (error && !factions) {
    if (typeof error === 'string' || error instanceof Error) console.error('[npc-loadouts] factions failed', error)
    return (
      <div className="space-y-6">
        <PageHeader title="NPC loadouts" description={DESCRIPTION} />
        <ErrorState title="The faction list didn't load" description="Try again in a moment." onRetry={refetch} />
      </div>
    )
  }
  if (loading || !factions) return <LoadingState label="Loading factions" />
  return <FactionList factions={factions} />
}
