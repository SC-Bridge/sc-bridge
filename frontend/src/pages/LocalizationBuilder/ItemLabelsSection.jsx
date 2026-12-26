import Toggle from '../../ui/Toggle'
import Disclosure from '../../ui/Disclosure'
import CategoryFieldConfig from './CategoryFieldConfig'
import { LABEL_CATEGORIES, buildPreviewLabel } from './constants'

// Labels added to item names in game, one kind of item at a time.
export default function ItemLabelsSection({ config, onUpdateConfig, getCatFormat, onUpdateCatFormat }) {
  return (
    <section aria-labelledby="loc-labels" className="space-y-4">
      <div className="max-w-prose">
        <h2 id="loc-labels" className="font-wide text-lg font-semibold text-ink">Item labels</h2>
        <p className="mt-1 text-base text-ink-muted">
          Adds facts such as maker, size and grade to item names in game. Switch on a kind of item, then choose its facts and their order.
        </p>
      </div>

      <ul className="space-y-3">
        {LABEL_CATEGORIES.map((cat) => {
          const on = !!config[cat.key]
          const fmt = getCatFormat(cat.dbKey)
          return (
            <li key={cat.key} className="rounded-xl border border-line bg-surface-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-48">
                  <h3 className="text-base font-semibold text-ink">{cat.label}</h3>
                  <p className="text-base text-ink-muted">{cat.desc}</p>
                </div>
                <Toggle
                  label={on ? 'On' : 'Off'}
                  checked={on}
                  onChange={(v) => onUpdateConfig({ [cat.key]: v })}
                  aria-label={`Labels on ${cat.noun}`}
                />
              </div>
              {on && (
                <div className="mt-3 space-y-3">
                  <p className="text-base text-ink-muted">
                    In game: <code data-code className="break-all font-mono text-ink">{buildPreviewLabel(cat.dbKey, fmt.fields, fmt.format)}</code>
                  </p>
                  <Disclosure summary="Choose the facts">
                    <CategoryFieldConfig
                      dbKey={cat.dbKey}
                      catFormat={fmt}
                      onChange={(next) => onUpdateCatFormat(cat.dbKey, next)}
                    />
                  </Disclosure>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
