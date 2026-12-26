import Toggle from '../../ui/Toggle'
import Tag from '../../ui/Tag'
import { ENHANCEMENTS } from './constants'

// String changes built from SC Bridge's own data.
export default function EnhancementsSection({ config, onUpdateConfig }) {
  return (
    <section aria-labelledby="loc-enhancements" className="space-y-4">
      <div className="max-w-prose">
        <h2 id="loc-enhancements" className="font-wide text-lg font-semibold text-ink">Enhancements</h2>
        <p className="mt-1 text-base text-ink-muted">
          Changes to many game strings at once, built from SC Bridge’s data. Switch one on to put it in your file.
        </p>
      </div>

      <ul className="space-y-3">
        {ENHANCEMENTS.map((e) => {
          const on = !!config[e.configKey]
          return (
            <li key={e.configKey} className="rounded-xl border border-line bg-surface-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-48 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-ink">{e.label}</h3>
                    <Tag>{e.count}</Tag>
                  </div>
                  <p className="text-base text-ink-muted">{e.desc}</p>
                  <p className="text-base text-ink-muted">
                    For example: <code data-code className="break-words font-mono text-ink">{e.example}</code>
                  </p>
                </div>
                <Toggle
                  label={on ? 'On' : 'Off'}
                  checked={on}
                  onChange={(v) => onUpdateConfig({ [e.configKey]: v })}
                  aria-label={e.label}
                />
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
