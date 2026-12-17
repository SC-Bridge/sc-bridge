import Sheet from '../../ui/Sheet'
import Stage from '../../ui/Stage'
import FactList from '../../ui/FactList'
import Checkbox from '../../ui/Checkbox'
import { renderUrl } from '../../lib/renders'
import { componentFacts, summary } from './componentsConfig'

// Every number for one component, opened from its row (UX overhaul plan 20).
export default function ComponentSheet({ item, apiType, selected, canAdd, onToggleCompare, onClose }) {
  const facts = item ? componentFacts(item, apiType) : []
  const description = item ? summary(item, { withClass: true }) : ''
  return (
    <Sheet
      title={item?.name || ''}
      description={description || undefined}
      open={Boolean(item)}
      onOpenChange={(open) => { if (!open) onClose() }}
    >
      {item && (
        <div className="space-y-6">
          {item.render && <Stage src={renderUrl(item.render, 512)} name={item.name} fit="width" className="aspect-[4/3] w-full" />}
          {facts.length > 0
            ? <FactList title="Stats" items={facts} />
            : <p className="text-base text-ink-muted">No detailed stats for this component yet.</p>}
          <Checkbox
            label={`Compare ${item.name}`}
            checked={selected}
            disabled={!selected && !canAdd}
            onChange={() => onToggleCompare(item.id)}
          />
        </div>
      )}
    </Sheet>
  )
}
