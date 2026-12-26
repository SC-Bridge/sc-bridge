import { useCallback } from 'react'
import { EyeOff, Plus } from 'lucide-react'
import Segmented from '../../ui/Segmented'
import Button from '../../ui/Button'
import OrderList from './OrderList'
import { CATEGORY_FIELDS, FIELD_LABELS } from './constants'

const POSITIONS = [
  { value: 'suffix', label: 'After the name' },
  { value: 'prefix', label: 'Before the name' },
]

// Which facts go in one kind of item's label, in what order, and where.
export default function CategoryFieldConfig({ dbKey, catFormat, onChange }) {
  const available = CATEGORY_FIELDS[dbKey] || []
  const { fields, format } = catFormat
  const hidden = available.filter((f) => !fields.includes(f))

  const setFields = useCallback((next) => onChange({ ...catFormat, fields: next }), [catFormat, onChange])

  return (
    <div className="space-y-4">
      <Segmented
        label="Where the label goes"
        options={POSITIONS}
        value={format}
        onChange={(v) => onChange({ ...catFormat, format: v })}
      />

      <div className="space-y-2">
        <h4 className="text-base font-semibold text-ink">In the label</h4>
        {fields.length > 0 ? (
          <OrderList
            label="Facts in the label"
            items={fields}
            itemKey={(f) => f}
            itemName={(f) => FIELD_LABELS[f] ?? f}
            renderItem={(f) => FIELD_LABELS[f] ?? f}
            onReorder={setFields}
            onRemove={(idx) => setFields(fields.filter((_, i) => i !== idx))}
            removeLabel="Leave out"
            removeIcon={EyeOff}
          />
        ) : (
          <p className="text-base text-ink-muted">Nothing yet: the name stays as it is.</p>
        )}
      </div>

      {hidden.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-base font-semibold text-ink">Left out</h4>
          <div className="flex flex-wrap gap-2">
            {hidden.map((f) => (
              <Button key={f} variant="secondary" onClick={() => setFields([...fields, f])}>
                <Plus aria-hidden="true" className="h-4 w-4" />
                Add {FIELD_LABELS[f] ?? f}
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
