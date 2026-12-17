import { useState, useMemo, useCallback } from 'react'
import Button from '../../ui/Button'
import Segmented from '../../ui/Segmented'
import { focusRing } from '../../ui/focusRing'
import { POWER_ICONS } from './PowerIcons'

const MODES = [
  { value: 'SCM', label: 'Combat' },
  { value: 'NAV', label: 'Navigation' },
]

// Which systems are off in each flight mode.
const MODE_OFF = {
  SCM: new Set(['qdrive']),
  NAV: new Set(['shield', 'weapon']),
}

// In the order the game's power screen shows them. A ship shows only the
// utility it has: tractor beam, mining or salvage.
const SUBSYSTEM_NAMES = {
  weapon: 'Weapons',
  engine: 'Engines',
  shield: 'Shields',
  qdrive: 'Quantum drive',
  tractor: 'Tractor beam',
  mining: 'Mining',
  salvage: 'Salvage',
  radar: 'Radar',
  lifesup: 'Life support',
  cooler: 'Cooler',
}
const SUBSYSTEM_ORDER = Object.keys(SUBSYSTEM_NAMES)

const keyOf = (sub) => (sub.instance ? `${sub.key}_${sub.instance}` : sub.key)
const nameOf = (sub) => (sub.instance ? `${SUBSYSTEM_NAMES[sub.key]} ${sub.instance}` : SUBSYSTEM_NAMES[sub.key])

// One column per system; each cooler gets its own. Weapons and shields have
// caps from the game data; the rest share the pool, so their max is a guide.
function buildSubsystems(components, ship) {
  const subs = []
  const list = components || []
  const has = (test) => list.some(test)

  if (has((c) => c.port_type === 'shield')) {
    const cap = ship?.shield_pool_max || 2
    subs.push({ key: 'shield', max: cap, default: cap })
  }
  if (has((c) => c.port_type === 'weapon' || c.port_type === 'turret')) {
    const cap = ship?.weapon_pool_size || 4
    subs.push({ key: 'weapon', max: cap, default: cap })
  }
  subs.push({ key: 'engine', max: 8, default: 4 })

  let coolers = 0
  for (const c of list) {
    if (c.port_type === 'cooler') {
      coolers += 1
      subs.push({ key: 'cooler', max: 5, default: 3, instance: coolers })
    }
  }
  if (has((c) => c.port_type === 'sensor')) subs.push({ key: 'radar', max: 5, default: 3 })
  if (has((c) => c.port_type === 'quantum_drive')) subs.push({ key: 'qdrive', max: 3, default: 1 })
  if (has((c) => c.component_type === 'TractorBeam')) subs.push({ key: 'tractor', max: 3, default: 1 })
  if (has((c) => c.component_type === 'WeaponMining' || c.component_type === 'MiningModifier')) subs.push({ key: 'mining', max: 3, default: 1 })
  if (has((c) => c.component_type === 'SalvageHead' || c.component_type === 'SalvageModifier')) subs.push({ key: 'salvage', max: 3, default: 1 })
  subs.push({ key: 'lifesup', max: 2, default: 1 })

  return subs.sort((a, b) => SUBSYSTEM_ORDER.indexOf(a.key) - SUBSYSTEM_ORDER.indexOf(b.key))
}

function defaultAllocations(subsystems, off) {
  const alloc = {}
  for (const sub of subsystems) alloc[keyOf(sub)] = off.has(sub.key) ? 0 : sub.default
  return alloc
}

function PowerColumn({ sub, filled, off, onSet }) {
  const name = nameOf(sub)
  const Icon = POWER_ICONS[sub.key]

  function onKeyDown(e) {
    if (off) return
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]
    if (e.key === 'Home') { e.preventDefault(); onSet(0); return }
    if (e.key === 'End') { e.preventDefault(); onSet(sub.max); return }
    if (step === undefined) return
    e.preventDefault()
    onSet(Math.max(0, Math.min(sub.max, filled + step)))
  }

  return (
    <div className="flex min-w-7 flex-1 flex-col items-center gap-2" title={off ? `${name}: off in this mode` : name}>
      <div
        role="slider"
        tabIndex={0}
        aria-label={name}
        aria-valuemin={0}
        aria-valuemax={sub.max}
        aria-valuenow={filled}
        aria-valuetext={off ? 'Off in this mode' : `${filled} of ${sub.max}`}
        aria-disabled={off || undefined}
        onKeyDown={onKeyDown}
        className={`flex w-full flex-col-reverse gap-1 rounded ${focusRing}`}
      >
        {Array.from({ length: sub.max }, (_, i) => (
          <div
            key={i}
            aria-hidden="true"
            onClick={() => { if (!off) onSet(i + 1 === filled ? i : i + 1) }}
            className={`h-3 w-full rounded-sm border ${
              off
                ? 'border-line opacity-40'
                : i < filled
                  ? 'border-accent bg-accent'
                  : 'cursor-pointer border-line bg-surface-raised hover:border-ink-muted'
            }`}
          />
        ))}
      </div>
      {Icon && <Icon aria-hidden="true" className={`h-7 w-7 ${off ? 'text-ink-muted opacity-40' : 'text-ink'}`} />}
    </div>
  )
}

// A planner for how the ship splits its power pips, like the game's power
// screen. It doesn't change the totals above.
export default function PowerPips({ components, ship }) {
  const [mode, setMode] = useState('SCM')
  const [allocations, setAllocations] = useState(null)
  const subsystems = useMemo(() => buildSubsystems(components, ship), [components, ship])
  const off = MODE_OFF[mode]
  const defaults = useMemo(() => defaultAllocations(subsystems, off), [subsystems, off])
  const current = allocations || defaults

  const totalPool = subsystems.reduce((sum, s) => sum + s.max, 0)
  const inUse = Object.values(current).reduce((sum, v) => sum + v, 0)

  const setLevel = useCallback((key, target) => {
    setAllocations((prev) => {
      const next = { ...(prev || defaults) }
      const now = next[key] || 0
      if (target > now) {
        const used = Object.values(next).reduce((sum, v) => sum + v, 0)
        next[key] = now + Math.min(target - now, totalPool - used)
      } else {
        next[key] = target
      }
      return next
    })
  }, [defaults, totalPool])

  if (!components?.length) return null

  return (
    <section aria-label="Power" className="space-y-4 rounded-xl border border-line bg-surface-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-wide text-xl font-semibold text-ink">Power</h2>
        <p className="text-sm text-ink-muted">{inUse} of {totalPool} pips in use</p>
      </div>
      <p className="max-w-prose text-sm text-ink-muted">
        Plan how the ship splits its power, as on the game's power screen. These pips don't change the totals.
      </p>
      <div className="flex max-w-2xl items-end gap-2 sm:gap-3">
        {subsystems.map((sub) => {
          const key = keyOf(sub)
          return (
            <PowerColumn
              key={key}
              sub={sub}
              filled={current[key] || 0}
              off={off.has(sub.key)}
              onSet={(level) => setLevel(key, level)}
            />
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Flight mode" options={MODES} value={mode} onChange={(m) => { setMode(m); setAllocations(null) }} />
        {allocations && (
          <Button variant="quiet" onClick={() => setAllocations(null)} aria-label="Put back power">Put back</Button>
        )}
      </div>
    </section>
  )
}
