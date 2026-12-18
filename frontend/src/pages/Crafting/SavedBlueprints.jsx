import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Bookmark, BookmarkPlus, Pencil, Trash2 } from 'lucide-react'
import {
  useUserBlueprints, setBlueprintState, updateUserBlueprint, deleteUserBlueprint, updateBlueprintBuild, deleteBlueprintBuild,
} from '../../hooks/useAPI'
import { useSession } from '../../lib/auth-client'
import Button from '../../ui/Button'
import Checkbox from '../../ui/Checkbox'
import Dialog from '../../ui/Dialog'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import IconButton from '../../ui/IconButton'
import LinkButton from '../../ui/LinkButton'
import LoadingState from '../../ui/LoadingState'
import Segmented from '../../ui/Segmented'
import Stepper from '../../ui/Stepper'
import TextField from '../../ui/TextField'
import { focusRing } from '../../ui/focusRing'
import CraftingTabs from './CraftingTabs'
import { filterSaved, readShow, savedCounts, savedName, savedSummary } from './simFacts'

// /crafting/saved (UX overhaul plan 25): the blueprints a player has marked
// owned or wishlisted, how many they have made, and their saved quality-sim
// builds. Signed out, it says what the page is for and offers sign in.

const plural = (n, one, many) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

export default function SavedBlueprints() {
  const { data: session } = useSession()
  const signedIn = !!session?.user
  const user = useUserBlueprints(signedIn)
  const [params, setParams] = useSearchParams()
  const [actionError, setActionError] = useState(null)

  if (!signedIn) {
    return (
      <CraftingTabs current="saved">
        <EmptyState
          title="Keep track of your blueprints"
          description="Mark the blueprints you own and the ones you want, count how many items you have made, and keep the quality-sim builds you save. Sign in to start."
          action={<LinkButton to="/login">Sign in</LinkButton>}
        />
      </CraftingTabs>
    )
  }
  if (user.loading) return <CraftingTabs current="saved"><LoadingState label="Loading your blueprints" /></CraftingTabs>
  if (user.error || !user.data) {
    return (
      <CraftingTabs current="saved">
        <ErrorState title="Your blueprints didn't load" description="Check your connection, then try again." onRetry={user.refetch} />
      </CraftingTabs>
    )
  }

  const items = user.data.items || []
  if (items.length === 0) {
    return (
      <CraftingTabs current="saved">
        <EmptyState
          title="No blueprints yet"
          description="Mark a blueprint as owned or add it to your wishlist, and it shows here."
          action={<LinkButton to="/crafting">Browse blueprints</LinkButton>}
        />
      </CraftingTabs>
    )
  }

  const show = readShow(params.get('show'))
  const counts = savedCounts(items)
  const shown = filterSaved(items, show)
  const made = items.reduce((n, i) => n + (Number.isFinite(i.crafted_quantity) ? i.crafted_quantity : 0), 0)
  const setShow = (v) => setParams((prev) => {
    const next = new URLSearchParams(prev)
    if (v === 'all') next.delete('show')
    else next.set('show', v)
    return next
  })

  async function act(run) {
    setActionError(null)
    try {
      await run()
    } catch {
      setActionError("Your blueprints didn't update. Try again.")
    }
    await user.refetch?.()
  }

  return (
    <CraftingTabs current="saved">
      <div className="space-y-6">
        <p className="text-base text-ink">
          {`${counts.owned.toLocaleString('en-US')} owned, ${counts.wishlist.toLocaleString('en-US')} on your wishlist, ${plural(counts.builds, 'saved build', 'saved builds')}, ${made.toLocaleString('en-US')} made.`}
        </p>
        <Segmented
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            { value: 'all', label: `All (${counts.all})` },
            { value: 'owned', label: `Owned (${counts.owned})` },
            { value: 'wishlist', label: `Wishlist (${counts.wishlist})` },
            { value: 'sim', label: `With builds (${counts.sim})` },
          ]}
        />
        {actionError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-card p-4">
            <p className="text-base text-ink">{actionError}</p>
            <Button variant="quiet" onClick={() => setActionError(null)}>Dismiss</Button>
          </div>
        )}
        {shown.length === 0 ? (
          <EmptyState
            title="Nothing here yet"
            description="No blueprint of yours matches this choice."
            action={<Button variant="secondary" onClick={() => setShow('all')}>Show all</Button>}
          />
        ) : (
          <ul aria-label="Your blueprints" className="space-y-4">
            {shown.map((item) => <SavedItem key={item.id} item={item} act={act} />)}
          </ul>
        )}
      </div>
    </CraftingTabs>
  )
}

function SavedItem({ item, act }) {
  const name = savedName(item)
  const summary = savedSummary(item)
  const page = item.crafting_blueprint_id ? `/crafting/${item.crafting_blueprint_id}` : null
  const owned = !!item.is_owned
  const wished = !!item.is_wishlist
  const builds = item.builds || []

  return (
    <li className="space-y-4 rounded-xl border border-line bg-surface-card p-4">
      <div className="space-y-1">
        <h3 className="text-lg font-semibold text-ink">
          {page ? <Link to={page} className={`rounded hover:text-accent ${focusRing}`}>{name}</Link> : name}
        </h3>
        {summary && <p className="text-sm text-ink-muted">{summary}</p>}
        {item.is_ptu_only ? <p className="text-sm text-ink-muted">Only on the test server for now.</p> : null}
        {item.nickname && <p className="text-sm text-ink-muted">{`Saved as "${item.nickname}".`}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Checkbox
          label="Owned"
          aria-label={`Owned, ${name}`}
          checked={owned}
          onChange={(on) => act(() => setBlueprintState({ blueprintUuid: item.blueprint_uuid, owned: on }))}
          className="text-sm"
        />
        <IconButton
          label={wished ? `Remove ${name} from your wishlist` : `Add ${name} to your wishlist`}
          icon={wished ? Bookmark : BookmarkPlus}
          aria-pressed={wished}
          onClick={() => act(() => setBlueprintState({ blueprintUuid: item.blueprint_uuid, wishlist: !wished }))}
          className={`border ${wished ? 'border-ink bg-ink text-surface-page hover:bg-ink' : 'border-line bg-surface-card'}`}
        />
        <Stepper
          label={`Made, ${name}`}
          visibleLabel="Made"
          value={item.crafted_quantity ?? 0}
          onChange={(q) => act(() => updateUserBlueprint(item.id, { craftedQuantity: Math.max(0, q) }))}
        />
        {page && (
          <LinkButton to={`${page}?tab=quality`} variant="quiet">
            <span aria-hidden="true">Quality sim</span>
            <span className="sr-only">Quality sim, {name}</span>
          </LinkButton>
        )}
        <ConfirmButton
          trigger={`Remove ${name}`}
          triggerText="Remove"
          title={`Remove ${name} from your blueprints?`}
          description="Its owned and wishlist marks, made count and saved builds go too."
          confirm="Remove"
          onConfirm={() => act(() => deleteUserBlueprint(item.id))}
        />
      </div>

      {builds.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm text-ink-muted">Saved builds</h4>
          <ul aria-label={`Builds for ${name}`} className="divide-y divide-line rounded-lg border border-line">
            {builds.map((build) => (
              <BuildRow key={build.id} build={build} page={page} act={act} />
            ))}
          </ul>
        </div>
      )}
    </li>
  )
}

function BuildRow({ build, page, act }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
      {page
        ? <Link to={`${page}?tab=quality&build=${build.id}`} className={`rounded text-base text-ink hover:text-accent ${focusRing}`}>{build.name}</Link>
        : <span className="text-base text-ink">{build.name}</span>}
      <div className="flex flex-wrap items-center gap-2">
        <Stepper
          label={`Made, ${build.name}`}
          visibleLabel="Made"
          value={build.crafted_quantity ?? 0}
          onChange={(q) => act(() => updateBlueprintBuild(build.id, { craftedQuantity: Math.max(0, q) }))}
        />
        <RenameBuild build={build} onRename={(n) => act(() => updateBlueprintBuild(build.id, { name: n }))} />
        <ConfirmButton
          trigger={`Delete ${build.name}`}
          icon={Trash2}
          title={`Delete ${build.name}?`}
          description="The build and its quality settings go for good."
          confirm="Delete build"
          onConfirm={() => act(() => deleteBlueprintBuild(build.id))}
        />
      </div>
    </li>
  )
}

// A button that asks before it acts. With icon it is an icon button,
// otherwise a quiet text button reading triggerText.
function ConfirmButton({ trigger, triggerText, icon, title, description, confirm, onConfirm }) {
  const [open, setOpen] = useState(false)
  const button = icon
    ? <IconButton label={trigger} icon={icon} className="border border-line bg-surface-card" />
    : (
      <Button variant="quiet">
        <span aria-hidden="true">{triggerText}</span>
        <span className="sr-only">{trigger}</span>
      </Button>
    )
  return (
    <Dialog title={title} description={description} open={open} onOpenChange={setOpen} trigger={button}>
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={() => setOpen(false)}>Keep it</Button>
        <Button onClick={() => { setOpen(false); onConfirm() }}>{confirm}</Button>
      </div>
    </Dialog>
  )
}

function RenameBuild({ build, onRename }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(build.name)
  const trimmed = name.trim()
  function save() {
    if (!trimmed) return
    setOpen(false)
    if (trimmed !== build.name) onRename(trimmed)
  }
  return (
    <Dialog
      title={`Rename ${build.name}`}
      open={open}
      onOpenChange={(o) => { setOpen(o); if (o) setName(build.name) }}
      trigger={<IconButton label={`Rename ${build.name}`} icon={Pencil} className="border border-line bg-surface-card" />}
    >
      <div className="space-y-4">
        <TextField label="Build name" value={name} onChange={setName} maxLength={100} onKeyDown={(e) => { if (e.key === 'Enter') save() }} />
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={save} disabled={!trimmed}>Save name</Button>
        </div>
      </div>
    </Dialog>
  )
}
