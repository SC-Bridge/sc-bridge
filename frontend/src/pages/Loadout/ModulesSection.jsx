import { useState } from 'react'
import { ChevronDown, ChevronRight, Check } from 'lucide-react'
import { focusRing } from '../../ui/focusRing'
import { visibleModules, visibleSelections, moduleLabel } from '../../lib/moduleVisibility'

function formatPortName(raw) {
  return raw
    .replace(/^hardpoint_/i, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase())
}

function isModuleOwned(displayName, ownedTitles) {
  if (!ownedTitles?.length || !displayName) return false
  const lower = displayName.toLowerCase()
  return ownedTitles.some(t => {
    const tl = t.toLowerCase()
    return tl.includes(lower) || lower.includes(tl)
  })
}

/**
 * Module slots for a ship. Read-only on the Ship DB (no onSelect); interactive
 * in the loadout planner when `onSelect` is provided — clicking an option
 * installs it. `selections` maps port_name → chosen module uuid; the effective
 * installed module per port is the selection, else the ship's default module.
 *
 * Modules with no display name (template / unreleased rows) are not listed —
 * see lib/moduleVisibility.js. A port left with nothing to list is dropped from
 * the section and the slot count, and a selection pointing at a hidden module
 * is ignored so the default shows as installed.
 */
export default function ModulesSection({ modules, ownedTitles, selections, onSelect }) {
  const [collapsed, setCollapsed] = useState(false)
  const editable = typeof onSelect === 'function'

  const shown = visibleModules(modules)
  if (!shown.length) return null
  const shownSelections = visibleSelections(modules, selections)

  // Group by port, de-duped by uuid.
  const seen = new Set()
  const byPort = new Map()
  for (const m of shown) {
    if (m.uuid && seen.has(m.uuid)) continue
    if (m.uuid) seen.add(m.uuid)
    const port = m.port_name || 'Default'
    if (!byPort.has(port)) byPort.set(port, [])
    byPort.get(port).push(m)
  }

  // Effective installed uuid per port: the user's selection, else the default.
  const installedByPort = {}
  for (const [port, list] of byPort.entries()) {
    const chosen = shownSelections?.[port]
    const def = list.find(m => m.is_default)
    installedByPort[port] = chosen || def?.uuid || null
  }

  const portCount = byPort.size
  const portLabel = portCount === 1 ? '1 slot' : `${portCount} slots`

  return (
    <section aria-label="Modules" className="rounded-xl border border-line bg-surface-card p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-3 px-3 pb-2">
        <h3 className="text-lg font-semibold text-ink">
          <button
            type="button"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed(c => !c)}
            className={`inline-flex min-h-11 items-center gap-2 rounded-lg ${focusRing}`}
          >
            {collapsed ? <ChevronRight aria-hidden="true" className="h-4 w-4" /> : <ChevronDown aria-hidden="true" className="h-4 w-4" />}
            Modules
          </button>
        </h3>
        <span className="text-sm text-ink-muted">{portLabel}</span>
        {editable && <span className="ml-auto text-sm text-ink-muted">Choose a module to install it</span>}
      </div>

      {!collapsed && (
        <div className="divide-y divide-line">
          {[...byPort.entries()].map(([portName, portModules]) => {
            const installedUuid = installedByPort[portName]
            return (
              <div key={portName} className="px-3 py-3">
                <h4 className="mb-2 text-sm text-ink-muted">{formatPortName(portName)}</h4>
                <div className="space-y-1">
                  {portModules.map(m => {
                    const owned = isModuleOwned(m.display_name, ownedTitles)
                    const installed = editable && m.uuid && m.uuid === installedUuid
                    const Row = editable ? 'button' : 'div'
                    return (
                      <Row
                        key={m.id ?? m.uuid}
                        data-testid="module-row"
                        {...(editable ? { onClick: () => onSelect(portName, m), type: 'button' } : {})}
                        className={`flex w-full min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-left text-sm transition-colors
                          ${installed ? 'border-ink bg-surface-raised' : 'border-line'}
                          ${editable ? `hover:bg-surface-raised ${focusRing}` : ''}`}
                      >
                        {m.size != null && <span className="text-ink-muted">Size {m.size}</span>}
                        <span className="flex-1 text-base text-ink">{moduleLabel(m)}</span>
                        {m.cargo > 0 && <span className="shrink-0 tabular-nums text-ink">{m.cargo.toLocaleString()} SCU</span>}
                        {m.price != null ? (
                          <span className="shrink-0 tabular-nums text-ink">{Math.round(m.price).toLocaleString()} aUEC</span>
                        ) : (
                          <span className="shrink-0 text-ink-muted">—</span>
                        )}
                        {installed && (
                          <span className="flex items-center gap-1 font-semibold text-ink">
                            <Check aria-hidden="true" className="h-4 w-4" /> Installed
                          </span>
                        )}
                        {!!m.is_default && !installed && <span className="text-ink-muted">Default</span>}
                        {owned && !installed && (
                          <span className="flex items-center gap-1 text-ink-muted">
                            <Check aria-hidden="true" className="h-4 w-4" /> Owned
                          </span>
                        )}
                      </Row>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
