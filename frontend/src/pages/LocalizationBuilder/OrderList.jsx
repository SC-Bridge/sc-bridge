import { GripVertical, ChevronUp, ChevronDown, X } from 'lucide-react'
import IconButton from '../../ui/IconButton'
import useDragReorder from './useDragReorder'
import { moveItem } from './localizationFacts'

// A list the player puts in order: drag a row by its grip (mouse or finger),
// or use its Move up and Move down buttons (keyboard and phone). Remove is
// always shown, not only on hover. readOnly shows the order with no controls.
export default function OrderList({
  label, items, itemKey, itemName, renderItem, onReorder, onRemove,
  removeLabel = 'Remove', removeIcon = X, numbered = false, readOnly = false,
}) {
  const drag = useDragReorder(items, onReorder)
  const width = items.length >= 10 ? 2 : 1
  const List = numbered ? 'ol' : 'ul'

  return (
    <List ref={drag.containerRef} aria-label={label} className="space-y-2">
      {items.map((item, idx) => {
        const name = itemName(item)
        const dragging = drag.dragIdx === idx
        const over = drag.dragIdx !== null && drag.overIdx === idx && !dragging
        return (
          <li
            key={itemKey(item, idx)}
            className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border bg-surface-card px-3 py-2 ${over ? 'border-accent' : 'border-line'} ${dragging ? 'opacity-50' : ''}`}
          >
            {numbered && (
              <span className="w-8 shrink-0 text-right text-base tabular-nums text-ink-muted">
                {String(idx + 1).padStart(width, '0')}.
              </span>
            )}
            {!readOnly && (
              <GripVertical
                aria-label="Drag to reorder"
                className="h-5 w-5 shrink-0 cursor-grab touch-none text-ink-muted active:cursor-grabbing"
                onPointerDown={(e) => drag.startDrag(e, idx)}
              />
            )}
            <span className="min-w-0 flex-1 basis-40 break-words text-base text-ink">{renderItem(item)}</span>
            {!readOnly && (
              <span className="ml-auto flex shrink-0">
                <IconButton label={`Move ${name} up`} icon={ChevronUp} disabled={idx === 0} onClick={() => onReorder(moveItem(items, idx, idx - 1))} />
                <IconButton label={`Move ${name} down`} icon={ChevronDown} disabled={idx === items.length - 1} onClick={() => onReorder(moveItem(items, idx, idx + 1))} />
                <IconButton label={`${removeLabel} ${name}`} icon={removeIcon} onClick={() => onRemove(idx)} />
              </span>
            )}
          </li>
        )
      })}
    </List>
  )
}
