import { useState } from 'react'
import { Bookmark, BookmarkPlus, Trash2 } from 'lucide-react'
import Tile from '../../ui/Tile'
import ListRow from '../../ui/ListRow'
import Checkbox from '../../ui/Checkbox'
import IconButton from '../../ui/IconButton'
import LinkButton from '../../ui/LinkButton'
import Button from '../../ui/Button'
import Stepper from '../../ui/Stepper'
import Dialog from '../../ui/Dialog'
import { renderUrl } from '../../lib/renders'
import { blueprintName, blueprintNumbers, blueprintSummary } from './blueprintFacts'

// One blueprint in Crafting's list, as a tile or a row (UX overhaul plan 24).
// The tile is the link to the blueprint; Compare, Owned, the wishlist and the
// quality sim sit beside it, not inside it, because a control cannot sit in a
// link. A saved build links to its quality sim and counts builds made.
// numbers: the list's lined-up numbers (lineUpNumbers); without them, the
// blueprint's own.
export default function BlueprintEntry({
  bp, numbers, view, signedIn, saved = null,
  compare, onToggleCompare, owned, onToggleOwned, wishlisted, onToggleWishlist, onSetMade, onDeleteBuild,
}) {
  const name = blueprintName(bp)
  const build = saved?.build ?? null
  const to = build
    ? `/crafting/${bp.id}?tab=quality${build.legacy ? '' : `&build=${build.id}`}`
    : `/crafting/${bp.id}`
  const facts = {
    to,
    src: renderUrl(bp.render, 512),
    name,
    maker: blueprintSummary(bp),
    note: build?.name,
    numbers: numbers ?? blueprintNumbers(bp, saved?.statsOverride ?? null),
  }
  const twoLines = signedIn && !build
  const room = twoLines ? 'pb-32' : 'pb-20'
  const wide = twoLines ? 'lg:pr-[30rem]' : 'lg:pr-72'
  const place = view === 'tiles'
    ? 'inset-x-4 bottom-3'
    : 'inset-x-4 bottom-3 lg:inset-x-auto lg:bottom-auto lg:right-4 lg:top-1/2 lg:-translate-y-1/2'

  return (
    <li className="relative">
      {view === 'tiles'
        ? <Tile {...facts} fit="contain" className={`h-full ${room}`} />
        : <ListRow {...facts} className={`${room} lg:pb-3 ${wide}`} />}
      <div className={`absolute flex flex-wrap items-center gap-x-4 gap-y-2 ${place}`}>
        {!build && (
          <Checkbox
            label="Compare"
            aria-label={`Compare ${name}`}
            checked={compare.checked}
            disabled={compare.disabled}
            onChange={() => onToggleCompare(bp)}
            className="text-sm"
          />
        )}
        {signedIn && !build && (
          <>
            <Checkbox label="Owned" aria-label={`Owned, ${name}`} checked={owned} onChange={(on) => onToggleOwned(bp, on)} className="text-sm" />
            <IconButton
              label={wishlisted ? `Remove ${name} from your wishlist` : `Add ${name} to your wishlist`}
              icon={wishlisted ? Bookmark : BookmarkPlus}
              aria-pressed={wishlisted}
              onClick={() => onToggleWishlist(bp, !wishlisted)}
              className={`border ${wishlisted ? 'border-ink bg-ink text-surface-page hover:bg-ink' : 'border-line bg-surface-card'}`}
            />
            <LinkButton to={`/crafting/${bp.id}?tab=quality`} variant="quiet">
              <span aria-hidden="true">Quality sim</span>
              <span className="sr-only">Quality sim, {name}</span>
            </LinkButton>
          </>
        )}
        {signedIn && build && !build.legacy && (
          <>
            <Stepper label={`Made, ${build.name}`} visibleLabel="Made" value={build.crafted_quantity ?? 0} onChange={(q) => onSetMade(build, q)} />
            <DeleteBuild build={build} onDelete={onDeleteBuild} />
          </>
        )}
      </div>
    </li>
  )
}

function DeleteBuild({ build, onDelete }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog
      title={`Delete ${build.name}?`}
      description="The build and its quality settings go for good."
      open={open}
      onOpenChange={setOpen}
      trigger={<IconButton label={`Delete ${build.name}`} icon={Trash2} className="border border-line bg-surface-card" />}
    >
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={() => setOpen(false)}>Keep it</Button>
        <Button onClick={() => { setOpen(false); onDelete(build) }}>Delete build</Button>
      </div>
    </Dialog>
  )
}
