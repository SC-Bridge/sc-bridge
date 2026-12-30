import { Bookmark, BookmarkPlus } from 'lucide-react'
import Tile from '../../ui/Tile'
import ListRow from '../../ui/ListRow'
import Checkbox from '../../ui/Checkbox'
import IconButton from '../../ui/IconButton'
import Stepper from '../../ui/Stepper'
import { renderUrl } from '../../lib/renders'
import { itemName, itemNumbers, itemSummary, sourcesNote } from './itemFinder'

// One item in the Item Finder list, as a tile or a row (UX overhaul plan 21).
// The tile is the link to the item's detail page; Compare, wishlist and the
// collected count sit beside it, not inside it, because a control cannot sit
// in a link. A saved build links to its build panel and counts builds made.
// numbers: the list's lined-up numbers (lineUpNumbers); without them, the
// item's own.
export default function ItemEntry({
  item, numbers, view, to, withCategory, crafted = 0, signedIn,
  compare, onToggleCompare, wishlisted, onToggleWishlist, collected = 0, onSetCollected, onSetMade,
}) {
  const build = item._build || null
  const name = itemName(item)
  const facts = {
    to,
    src: renderUrl(item.render, 512),
    name,
    maker: itemSummary(item, { withCategory, crafted }),
    note: sourcesNote(item),
    numbers: numbers ?? itemNumbers(item),
  }
  // Room under the facts for the controls: one line for Compare (or a
  // build's Made count), two once the wishlist and Collected count join it.
  const twoLines = signedIn && !build
  const room = twoLines ? 'pb-32' : 'pb-20'
  const wide = twoLines ? 'lg:pr-[24rem]' : 'lg:pr-56'
  const place = view === 'tiles'
    ? 'inset-x-4 bottom-3 justify-between'
    : 'inset-x-4 bottom-3 lg:inset-x-auto lg:bottom-auto lg:right-4 lg:top-1/2 lg:-translate-y-1/2'

  return (
    <li className="relative">
      {view === 'tiles'
        ? <Tile {...facts} fit="contain" className={`h-full ${room}`} />
        : <ListRow {...facts} className={`${room} lg:pb-3 ${wide}`} />}
      <div className={`absolute flex flex-wrap items-center gap-2 ${place}`}>
        {!build && (
          <Checkbox
            label={<><span aria-hidden="true">Compare</span><span className="sr-only">Compare {name}</span></>}
            checked={compare.checked}
            disabled={compare.disabled}
            onChange={() => onToggleCompare(item.uuid)}
            className="text-sm"
          />
        )}
        {signedIn && !build && (
          <span className="flex items-center gap-2">
            <IconButton
              label={wishlisted ? `Remove ${name} from your wishlist` : `Add ${name} to your wishlist`}
              icon={wishlisted ? Bookmark : BookmarkPlus}
              aria-pressed={wishlisted}
              onClick={() => onToggleWishlist(item.uuid, wishlisted)}
              className={`border ${wishlisted ? 'border-ink bg-ink text-surface-page hover:bg-ink' : 'border-line bg-surface-card'}`}
            />
            <Stepper label={`Collected, ${name}`} visibleLabel="Collected" value={collected} onChange={(q) => onSetCollected(item.uuid, q)} />
          </span>
        )}
        {signedIn && build && (
          <Stepper label={`Made, ${name}`} visibleLabel="Made" value={build.crafted ?? 0} onChange={(q) => onSetMade(build.id, q)} />
        )}
      </div>
    </li>
  )
}
