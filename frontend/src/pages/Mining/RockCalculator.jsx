// The rock calculator, /mining?tab=calculator (UX overhaul plan 37): set a
// loadout and the rock you scanned, and see whether it cracks. Built from the
// Showroom kit. The maths is unchanged from before the rebuild; the verdict and
// the rock's stability are said in words, not in red and green.
import { useState, useMemo, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  SHIP_PRESETS, MOD_KEYS,
  computeEffectiveModifiers,
  friendlyElementName, instabilityBand,
} from './miningUtils'
import { computeQualityBand } from './computeEffectiveRockStats'
import { computeDamageFactor } from './computeRockResistance'
import { resolveRockEntity, buildMedianBaseByCategory } from './resolveRockEntity'
import { computeCrackFeasibility } from './computeCrackFeasibility'
import MassSlider from './MassSlider'
import { encodeLoadoutParams, decodeLoadoutParams } from './loadoutCodec'
import {
  serializeLoadout, resolveLoadout, upsertLoadout, removeLoadout,
  readLocalLoadouts, writeLocalLoadouts,
} from './loadoutStore'
import { useSession } from '../../lib/auth-client'
import { usePreferences, setPreferences } from '../../hooks/useAPI'
import DepositPicker from './DepositPicker'
import { modifierRows } from './miningPages'
import { signedPct } from './miningList'
import Select from '../../ui/Select'
import TextField from '../../ui/TextField'
import Button from '../../ui/Button'
import Dialog from '../../ui/Dialog'
import KeyNumbers from '../../ui/KeyNumbers'
import DataTable from '../../ui/DataTable'
import Disclosure from '../../ui/Disclosure'
import LinkList from '../../ui/LinkList'
import ZoneBar from '../../ui/ZoneBar'

/** Plain-language difficulty of a composition element, from its signed
 *  resistance modifier and raw instability, so a player reads "Easy" or
 *  "Brutal" rather than two numbers. */
function elementDifficulty(stats) {
  const r = stats?.element_resistance
  const i = stats?.element_instability
  if (r == null && i == null) return null
  if ((r ?? 0) >= 0.6 || (i ?? 0) >= 700) return 'Brutal'
  if ((r ?? 0) >= 0.3 || (i ?? 0) >= 400) return 'Tough'
  if ((r ?? 0) <= -0.3 && (i ?? 0) < 100) return 'Easy'
  return 'Moderate'
}

// computeEffectiveRockStats reads element stats under `element_`-prefixed keys
// (element_resistance, element_instability, …) but the mineable_elements rows
// from /api/gamedata/mining carry UNPREFIXED columns (resistance, instability,
// …). Map them here — without this the join "succeeds" but every stat reads
// undefined → 0, so resistance/instability deltas are silently inert for every
// rock (quantainium looks identical to iron).
export function elementStats(row) {
  if (!row) return {}
  return {
    element_resistance: row.resistance,
    element_instability: row.instability,
    element_optimal_window_midpoint: row.optimal_window_midpoint,
    element_optimal_window_thinness: row.optimal_window_thinness,
    element_explosion_multiplier: row.explosion_multiplier,
  }
}

export function buildElements(compositionUuid, compositions, elements) {
  const comp = compositions.find((c) => c.uuid === compositionUuid)
  if (!comp?.composition_json) return []
  let parsed = []
  try { parsed = JSON.parse(comp.composition_json) } catch { return [] }
  return parsed.map((el) => {
    const match = elements.find((e) => e.class_name?.toLowerCase() === el.element?.toLowerCase())
    return { ...el, stats: elementStats(match) }
  })
}

// Per-equipment-scope Rock Mass slider config. `mining_global_params.scope`
// values are 'ship' | 'fps' | 'ground_vehicle' (see migration
// 0251_mining_global_params.sql). Only 'ship' is wired into RockCalculator
// today — see the `massScope` comment below — but the fps/ground_vehicle
// rows are kept ready so threading the real equipment scope through later is
// a config lookup, not a rewrite.
//
// No unit: the mass a player reads off the scan HUD is a bare number, and
// calling it kg would invent a unit the game never states.
const MASS_SCOPE_CONFIG = {
  ship: { min: 0, max: 40000, default: 8000, step: 100 },
  fps: { min: 0, max: 10, default: 1, step: 0.1 },
  ground_vehicle: { min: 0, max: 2000, default: 400, step: 10 },
}

// Fit a mass to a scope's config: keep it when the new scope can represent
// it, otherwise fall back to that scope's default. The three scopes' ranges
// barely overlap (ship tops out at 40000, fps at 10), so carrying a mass
// across a scope swap unchanged would leave the slider pinned off-scale.
export function clampMassToScope(mass, config) {
  if (typeof mass !== 'number' || !Number.isFinite(mass)) return config.default
  return mass >= config.min && mass <= config.max ? mass : config.default
}

// Format a best-case crack time (seconds, continuous) as a short duration.
// Sub-10s values keep one decimal — the difference between 0.4s and 4s
// matters at that scale, whole-second precision doesn't.
export function formatDuration(seconds) {
  if (typeof seconds !== 'number' || !(seconds > 0)) return '--'
  if (seconds < 10) return `${seconds.toFixed(1)}s`
  if (seconds < 60) return `${Math.round(seconds)}s`
  if (seconds >= 3600) {
    const h = Math.floor(seconds / 3600)
    const hm = Math.round((seconds % 3600) / 60)
    return hm > 0 ? `${h}h ${hm}m` : `${h}h`
  }
  const m = Math.floor(seconds / 60)
  const s = Math.round(seconds % 60)
  return s > 0 ? `${m}m ${s}s` : `${m}m`
}

// A power margin as a signed percentage, with a true minus sign: whole
// numbers, or one decimal under 1% so a thin margin never reads as 0%.
function marginText(pct) {
  if (pct === 0) return '0%'
  const r = Math.abs(pct) < 1 ? Math.round(pct * 10) / 10 : Math.round(pct)
  if (r === 0) return pct > 0 ? 'Under +0.1%' : 'Under −0.1%'
  return `${r > 0 ? '+' : '−'}${Math.abs(r)}%`
}

const shareText = (min, max) => {
  const lo = Math.round(min ?? 0)
  const hi = Math.round(max)
  return lo === hi ? `${hi}%` : `${lo}–${hi}%`
}

// What each stability band means for the player.
const BAND_ADVICE = {
  Stable: 'Forgiving: little danger of a catastrophic shatter.',
  Twitchy: 'Stay attentive: overcharging will shatter it.',
  Volatile: 'Dangerous: overcharge even slightly and it shatters.',
  Extreme: 'Brutal: the shatter window is unforgiving.',
}

// Modules excluded from ship-context picker — these are vehicle-only mining
// attachments (ATLS exosuit and ROC ground vehicle) per CIG's
// RequiredPortTags=ATLSModifier/ROCdsModifier on their host entities. They
// share `miningConsumable` with ship modules so they leak into ship pickers
// unless explicitly filtered.
const VEHICLE_ONLY_MODULE_NAMES = new Set(['ATLS GEO Module', 'ROC Module'])

const ELEMENT_COLUMNS = [
  { key: 'element', label: 'Element' },
  { key: 'share', label: 'Share', align: 'right' },
  { key: 'difficulty', label: 'How hard' },
  { key: 'resistance', label: 'Resistance', align: 'right' },
  { key: 'instability', label: 'Instability', align: 'right' },
]

function Section({ id, title, children }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="font-wide text-xl font-semibold text-ink">{title}</h2>
      {children}
    </section>
  )
}

function SavedLoadout({ entry, onApply, onDelete }) {
  const [open, setOpen] = useState(false)
  return (
    <li className="flex items-center gap-2">
      <Button variant="secondary" onClick={() => onApply(entry)} className="min-w-0 flex-1 justify-start">
        <span className="truncate">{entry.name}</span>
        <span className="text-ink-muted">{SHIP_PRESETS[entry.ship]?.name ?? 'Ship'}</span>
      </Button>
      <Dialog
        title={`Delete ${entry.name}?`}
        description="The saved loadout goes for good."
        open={open}
        onOpenChange={setOpen}
        trigger={(
          <Button variant="quiet">
            <span aria-hidden="true">Delete</span>
            <span className="sr-only">Delete {entry.name}</span>
          </Button>
        )}
      >
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={() => setOpen(false)}>Keep it</Button>
          <Button onClick={() => { setOpen(false); onDelete(entry.name) }}>Delete loadout</Button>
        </div>
      </Dialog>
    </li>
  )
}

export default function RockCalculator({ data }) {
  const [shipIndex, setShipIndex] = useState(0)
  const ship = SHIP_PRESETS[shipIndex]

  const [laserIds, setLaserIds] = useState({})
  const [moduleIds, setModuleIds] = useState({})
  const [gadget, setGadget] = useState(null)
  const [pick, setPick] = useState({ depositName: null, compositionUuid: null })

  const lasers = data?.lasers || []
  const modules = data?.modules || []
  const gadgets = data?.gadgets || []
  const compositions = data?.compositions || []
  const elements = data?.elements || []

  // ── Deep-link: hydrate state from the URL once data is available, then keep
  //    the URL in sync as the loadout/rock changes (shareable scenario). We
  //    only touch our own keys so the parent's `tab` param is preserved.
  const [searchParams, setSearchParams] = useSearchParams()
  // `hydrated` is state (not a ref) so the URL-writer below only runs on the
  // render AFTER hydration — the hydrated values are applied in the same batch
  // as setHydrated(true), so the writer never clobbers the incoming link with
  // default state first.
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => {
    if (hydrated || !data) return
    const decoded = decodeLoadoutParams(searchParams, data, SHIP_PRESETS.length)
    if (decoded) {
      setShipIndex(decoded.shipIndex)
      setLaserIds(decoded.laserIds)
      setModuleIds(decoded.moduleIds)
      setGadget(decoded.gadget)
      setPick(decoded.pick)
    }
    setHydrated(true)
  }, [data, searchParams, hydrated])

  useEffect(() => {
    if (!hydrated) return
    const next = encodeLoadoutParams({ shipIndex, laserIds, moduleIds, gadget, pick })
    setSearchParams((prev) => {
      const merged = new URLSearchParams(prev)
      // Drop our keys, then re-add the current set (so removals clear from URL).
      for (const k of [...merged.keys()]) {
        if (k === 'ship' || k === 'gadget' || k === 'rock' || k === 'el'
            || /^l\d+$/.test(k) || /^m\d+-\d+$/.test(k)) merged.delete(k)
      }
      for (const [k, v] of Object.entries(next)) merged.set(k, v)
      return merged
    }, { replace: true })
  }, [hydrated, shipIndex, laserIds, moduleIds, gadget, pick, setSearchParams])

  // ── Saved loadouts: account-backed when logged in, localStorage otherwise.
  const { data: session } = useSession()
  const isLoggedIn = !!session?.user
  const { data: prefs } = usePreferences({ skip: !isLoggedIn })
  const [loadouts, setLoadouts] = useState([])
  const [loadoutName, setLoadoutName] = useState('')

  // Load saved loadouts from the right source once we know auth state.
  useEffect(() => {
    if (isLoggedIn) {
      if (prefs === null) return // still loading
      try {
        const arr = prefs?.miningLoadouts ? JSON.parse(prefs.miningLoadouts) : []
        setLoadouts(Array.isArray(arr) ? arr : [])
      } catch { setLoadouts([]) }
    } else {
      setLoadouts(readLocalLoadouts())
    }
  }, [isLoggedIn, prefs])

  const persistLoadouts = useCallback((next) => {
    setLoadouts(next)
    if (isLoggedIn) {
      setPreferences({ miningLoadouts: next.length ? JSON.stringify(next) : null })
        .catch((err) => console.error('[mining] save loadouts failed:', err))
    } else {
      writeLocalLoadouts(next)
    }
  }, [isLoggedIn])

  const hasLoadout = Object.values(laserIds).some(Boolean)

  const saveCurrentLoadout = useCallback(() => {
    const name = loadoutName.trim()
    if (!name || !hasLoadout) return
    persistLoadouts(upsertLoadout(loadouts, serializeLoadout(name, { shipIndex, laserIds, moduleIds, gadget })))
    setLoadoutName('')
  }, [loadoutName, hasLoadout, loadouts, shipIndex, laserIds, moduleIds, gadget, persistLoadouts])

  const applyLoadout = useCallback((entry) => {
    const r = resolveLoadout(entry, data)
    setShipIndex(r.shipIndex)
    setLaserIds(r.laserIds)
    setModuleIds(r.moduleIds)
    setGadget(r.gadget)
  }, [data])

  const deleteLoadout = useCallback((name) => {
    persistLoadouts(removeLoadout(loadouts, name))
  }, [loadouts, persistLoadouts])

  // Show every composition that has a deposit_name. Comps without a direct
  // mineable_rock_entities row (the CommonShipMineables_X shared templates)
  // still get math via resolveRockEntity's median fallback below — they're
  // exactly what a player scans in the wild, so they MUST be visible.
  const pickerCompositions = useMemo(
    () => (compositions ?? []).filter((c) => c.deposit_name),
    [compositions],
  )

  const medianBaseByCategory = useMemo(
    () => buildMedianBaseByCategory(data?.rock_entities ?? []),
    [data?.rock_entities],
  )

  const shipScopeParams = useMemo(
    () => (data?.global_params ?? []).find((p) => p.scope === 'ship') ?? null,
    [data?.global_params],
  )

  // Rock Mass slider (crack feasibility). RockCalculator doesn't yet thread a
  // real per-equipment scope through to its math — `shipScopeParams` above
  // resolves 'ship' unconditionally, even when the ROC or FPS Multi-Tool
  // SHIP_PRESETS entry is active — so mass stays on 'ship' too for now.
  // Swapping to the real scope means making `massScope` derived rather than
  // constant; the slider range, global-params row and the mass reset below
  // all follow from it, so nothing else here needs rewriting.
  const massScope = 'ship'
  const massConfig = MASS_SCOPE_CONFIG[massScope]
  const [mass, setMass] = useState(massConfig.default)

  // A scope swap changes the mass range by three orders of magnitude, so the
  // mass carried over from the previous scope has to be refitted — otherwise
  // a ship's 8000 survives into the FPS scope, whose slider maxes out at 10.
  useEffect(() => {
    setMass((prev) => clampMassToScope(prev, MASS_SCOPE_CONFIG[massScope]))
  }, [massScope])

  const massScopeParams = useMemo(
    () => (data?.global_params ?? []).find((p) => p.scope === massScope) ?? null,
    [data?.global_params, massScope],
  )

  const result = useMemo(() => {
    let totalDps = 0
    const allMods = {}
    for (const key of MOD_KEYS) allMods[key] = 0

    for (let i = 0; i < ship.slots.length; i++) {
      const laser = laserIds[i]
      if (!laser) continue

      const slotModules = []
      for (let j = 0; j < (laser.module_slots || 0); j++) {
        const mod = moduleIds[`${i}-${j}`]
        if (mod) slotModules.push(mod)
      }

      // Module damage multipliers stack multiplicatively on the host laser
      // (Rieger MK3 ×1.25, Surge ×1.5, Focus MK1 ×0.85, ArgoGEO ×0.15).
      // `?? 1` so a legitimate 0 multiplier isn't silently neutralised.
      const damageMult = slotModules.reduce((p, m) => p * (m.damage_multiplier ?? 1), 1)
      totalDps += (laser.beam_dps || 0) * damageMult

      const mods = computeEffectiveModifiers(laser, slotModules, i === 0 ? gadget : null)
      for (const key of MOD_KEYS) allMods[key] += mods[key]
    }

    return { totalDps, mods: allMods }
  }, [ship, laserIds, moduleIds, gadget])

  // Per-stat quality band. For each target composition we sample the quality
  // roll (lean/avg/rich); across variants (generic deposit mode) we average
  // each quality point. `band[key] = { lean, avg, rich }`. The `avg` point is
  // the expected rock and drives the crack verdict; lean→rich shows
  // how difficulty (esp. instability) climbs with quality.
  const aggregatedStats = useMemo(() => {
    if (!pick.depositName) return null
    const BAND_KEYS = ['rock_resistance', 'effective_instability_delta']

    const targets = pick.compositionUuid
      ? [pick.compositionUuid]
      : pickerCompositions.filter((c) => c.deposit_name === pick.depositName).map((c) => c.uuid)

    const perVariant = targets
      .map((uuid) => {
        const entity = resolveRockEntity(uuid, compositions, data?.rock_entities, medianBaseByCategory)
        const qb = computeQualityBand({
          rockEntity: entity,
          elements: buildElements(uuid, compositions, elements),
          globalParams: shipScopeParams,
          laserMods: result.mods,
        })
        if (!qb) return null
        return { ...qb, is_fallback: !!entity?.is_fallback }
      })
      .filter(Boolean)

    if (perVariant.length === 0) return null
    const anyFallback = perVariant.some((v) => v.is_fallback)

    // band[key] = { lean, avg, rich } averaged across variants at each quality point
    const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length
    const band = {}
    for (const k of BAND_KEYS) {
      band[k] = {
        lean: mean(perVariant.map((v) => v.lean?.[k] ?? v.avg[k])),
        avg: mean(perVariant.map((v) => v.avg[k])),
        rich: mean(perVariant.map((v) => v.rich?.[k] ?? v.avg[k])),
      }
    }
    return { band, count: perVariant.length, is_fallback: anyFallback }
  }, [pick, pickerCompositions, compositions, elements, data?.rock_entities, shipScopeParams, medianBaseByCategory, result.mods])

  // Derive display values from the band's avg (expected) quality point.
  const displayStats = useMemo(() => {
    if (!aggregatedStats) return null

    const get = (key) => aggregatedStats.band?.[key]?.avg ?? null

    const instabilityDelta = get('effective_instability_delta') ?? 0

    // The rock's real (element-composed) resistance eats a fraction of the
    // beam: effectiveDPS = totalDps × damageFactor. This is the number the
    // crack verdict runs on — see the resistance-composition findings doc.
    const rockResistance = get('rock_resistance') ?? 0
    const damageFactor = computeDamageFactor(rockResistance, result.mods.mod_resistance || 0)

    const band = instabilityBand(instabilityDelta)
    const leanInstability = aggregatedStats.band?.effective_instability_delta?.lean
    const richInstability = aggregatedStats.band?.effective_instability_delta?.rich

    return { damageFactor, band, leanInstability, richInstability }
  }, [aggregatedStats, result.mods])

  // Crack feasibility runs on resistance-adjusted DPS, from the same avg
  // quality point the rest of the results panel displays.
  const crackFeasibility = useMemo(
    () => computeCrackFeasibility({
      mass,
      globalParams: massScopeParams,
      effectiveDPS: result.totalDps * (displayStats?.damageFactor ?? 1),
    }),
    [mass, massScopeParams, result.totalDps, displayStats?.damageFactor],
  )

  // Elements list for single-variant display. A composition can list the same
  // element as multiple parts (e.g. CommonShipMineables_Iron has two iron_ore
  // bands with different quality_scale) — merge them per element for display
  // (min of mins, max of maxes) so the player sees "Iron Ore" once. The math
  // (aggregatedStats) still uses the raw per-part breakdown.
  const displayElements = useMemo(() => {
    if (!pick.compositionUuid) return []
    const raw = buildElements(pick.compositionUuid, compositions, elements)
    const merged = new Map()
    for (const el of raw) {
      const key = el.element
      const prev = merged.get(key)
      if (!prev) {
        merged.set(key, { ...el })
      } else {
        prev.min_pct = Math.min(prev.min_pct ?? 0, el.min_pct ?? 0)
        prev.max_pct = Math.max(prev.max_pct ?? 0, el.max_pct ?? 0)
      }
    }
    return [...merged.values()]
  }, [pick.compositionUuid, compositions, elements])

  const hasResults = pick.depositName && hasLoadout && displayStats


  const laserOptions = (slotSize) => [
    { value: '', label: 'None' },
    ...lasers.filter((l) => l.size === slotSize).map((l) => ({
      value: String(l.id),
      label: Number.isFinite(l.beam_dps)
        ? `${l.name} (S${l.size}), ${l.beam_dps.toLocaleString('en-US', { maximumFractionDigits: 1 })} power`
        : `${l.name} (S${l.size})`,
    })),
  ]

  const moduleOptions = useMemo(() => {
    const eligible = modules.filter((m) => !VEHICLE_ONLY_MODULE_NAMES.has(m.name))
    const toOption = (m) => ({
      value: String(m.id),
      // Uses and lifetime for actives, so players see how long one lasts.
      label: m.type === 'active' && m.charges != null && m.lifetime != null
        ? `${m.name}, ${m.charges} uses, ${m.lifetime} s`
        : m.name,
    })
    const groups = [
      { label: 'Active', options: eligible.filter((m) => m.type === 'active').map(toOption) },
      { label: 'Passive', options: eligible.filter((m) => m.type === 'passive').map(toOption) },
      { label: 'Other', options: eligible.filter((m) => m.type !== 'active' && m.type !== 'passive').map(toOption) },
    ].filter((g) => g.options.length > 0)
    return [{ value: '', label: 'None' }, ...groups]
  }, [modules])

  const gadgetOptions = [
    { value: '', label: 'None' },
    ...gadgets.map((g) => ({ value: String(g.id), label: g.name })),
  ]

  const bonuses = modifierRows(result.mods)
  const elementRows = displayElements
    .filter((el) => el.max_pct != null)
    .map((el, i) => ({
      key: `${el.element}-${i}`,
      element: friendlyElementName(el.element),
      share: shareText(el.min_pct, el.max_pct),
      difficulty: elementDifficulty(el.stats),
      resistance: el.stats?.element_resistance != null ? signedPct(el.stats.element_resistance) : null,
      instability: el.stats?.element_instability != null ? Math.round(el.stats.element_instability).toLocaleString('en-US') : null,
    }))

  const showSpread = displayStats
    && displayStats.leanInstability != null && displayStats.richInstability != null
    && Math.abs(displayStats.leanInstability - displayStats.richInstability) > 1e-6

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
      <div className="space-y-10">
        <Section id="calc-loadout" title="Your loadout">
          <Select
            label="Ship"
            value={String(shipIndex)}
            onChange={(v) => {
              setShipIndex(Number(v))
              setLaserIds({})
              setModuleIds({})
              setGadget(null)
            }}
            options={SHIP_PRESETS.map((p, i) => ({ value: String(i), label: p.name }))}
            className="w-full"
          />
          {ship.slots.map((slot, i) => {
            const laser = laserIds[i]
            return (
              <fieldset key={i} className="space-y-3 rounded-xl border border-line bg-surface-card p-4">
                <legend className="px-1 text-base font-semibold text-ink">{slot.label}</legend>
                <Select
                  label="Laser"
                  value={laser ? String(laser.id) : ''}
                  onChange={(val) => {
                    const found = lasers.find((l) => String(l.id) === val)
                    setLaserIds((prev) => ({ ...prev, [i]: found || null }))
                  }}
                  options={laserOptions(slot.size)}
                  className="w-full"
                />
                {laser && laser.module_slots > 0 && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    {Array.from({ length: laser.module_slots }, (_, j) => (
                      <Select
                        key={j}
                        label={`Module ${j + 1}`}
                        value={moduleIds[`${i}-${j}`] ? String(moduleIds[`${i}-${j}`].id) : ''}
                        onChange={(val) => {
                          const found = modules.find((m) => String(m.id) === val)
                          setModuleIds((prev) => ({ ...prev, [`${i}-${j}`]: found || null }))
                        }}
                        options={moduleOptions}
                        className="w-full"
                      />
                    ))}
                  </div>
                )}
              </fieldset>
            )
          })}
          <Select
            label="Gadget"
            value={gadget ? String(gadget.id) : ''}
            onChange={(val) => setGadget(gadgets.find((g) => String(g.id) === val) || null)}
            options={gadgetOptions}
            className="w-full"
          />
        </Section>

        <Section id="calc-rock" title="The rock">
          <DepositPicker compositions={pickerCompositions} value={pick} onChange={setPick} />
        </Section>

        <Section id="calc-saved" title="Saved loadouts">
          <p className="max-w-prose text-base text-ink-muted">
            Save the ship, lasers, modules and gadget to load them again later. The rock is not saved.
          </p>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => { e.preventDefault(); saveCurrentLoadout() }}
          >
            <TextField
              label="Loadout name"
              value={loadoutName}
              onChange={setLoadoutName}
              maxLength={40}
              className="min-w-0 flex-1"
            />
            <Button type="submit" variant="secondary" disabled={!loadoutName.trim() || !hasLoadout}>Save loadout</Button>
          </form>
          {loadouts.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm text-ink-muted">{isLoggedIn ? 'Saved to your account' : 'Saved in this browser'}</p>
              <ul aria-label="Saved loadouts" className="space-y-2">
                {loadouts.map((lo) => (
                  <SavedLoadout key={lo.name} entry={lo} onApply={applyLoadout} onDelete={deleteLoadout} />
                ))}
              </ul>
            </div>
          )}
        </Section>
      </div>

      <div className="space-y-10">
        {hasResults ? (
          <>
            {/* The mass slider stays even when there is no verdict (mass 0,
                or no scope params): it is the one control that can bring a
                verdict back. */}
            <Section id="calc-verdict" title="Can it crack?">
              <MassSlider
                value={mass}
                min={massConfig.min}
                max={massConfig.max}
                step={massConfig.step}
                defaultValue={massConfig.default}
                label="Rock mass"
                onChange={setMass}
              />
              <p className="text-base text-ink-muted">Use the mass your scan shows.</p>
              {crackFeasibility && (
                <div className="space-y-3 rounded-xl border border-line bg-surface-card p-4">
                  <p className="font-wide text-2xl font-semibold text-ink">{crackFeasibility.canCrack ? 'Can crack' : "Can't crack"}</p>
                  <KeyNumbers
                    items={[
                      crackFeasibility.canCrack && { label: 'Best case', value: formatDuration(crackFeasibility.timeToCrack) },
                      { label: 'Power margin', value: marginText(crackFeasibility.marginPct) },
                    ].filter(Boolean)}
                  />
                  <p className="text-base text-ink-muted">
                    {crackFeasibility.canCrack
                      ? 'Your lasers fill the rock faster than it drains, after its resistance.'
                      : 'The rock drains power faster than your lasers fill it, after its resistance. Add lasers, power modules or less resistance.'}
                  </p>
                </div>
              )}
              {aggregatedStats?.count > 1 && (
                <p className="text-base text-ink-muted">
                  Numbers are the average of its {aggregatedStats.count} variants. Choose a dominant element for one variant.
                </p>
              )}
              {aggregatedStats?.is_fallback && (
                <p className="text-base text-ink-muted">
                  Typical values: the game data has no figures for this rock, so these are the middle of similar rocks.
                </p>
              )}
            </Section>

            <Section id="calc-stability" title="Stability">
              <p className="font-wide text-2xl font-semibold text-ink">{displayStats.band.label}</p>
              <ZoneBar zones={[{ key: 'instability', from: 0, to: displayStats.band.barPct / 100 }]} />
              <p className="text-base text-ink">
                Instability {Math.round(displayStats.band.value).toLocaleString('en-US')} of 1,000, {displayStats.band.risk}. {BAND_ADVICE[displayStats.band.label]}
              </p>
              <p className="text-base text-ink-muted">
                Richer rolls of this rock are less stable
                {showSpread && <>: from {Math.round(displayStats.leanInstability).toLocaleString('en-US')} for a lean rock to {Math.round(displayStats.richInstability).toLocaleString('en-US')} for a rich one</>}.
              </p>
            </Section>


            {elementRows.length > 0 && (
              <Section id="calc-elements" title="What's in it">
                <DataTable label="What's in the rock" columns={ELEMENT_COLUMNS} rows={elementRows} />
              </Section>
            )}

            {bonuses.length > 0 && (
              <Disclosure summary="Your laser and module bonuses" detail={`${bonuses.length} changes`}>
                <LinkList label="Your laser and module bonuses" items={bonuses} />
              </Disclosure>
            )}
          </>
        ) : (
          <div className="rounded-xl border border-line bg-surface-card p-6">
            <p className="text-base text-ink-muted">
              {pick.depositName && hasLoadout
                ? 'The game data has no figures for this rock, so the calculator can’t work it out. Try another variant.'
                : 'Choose a laser and the rock you scanned to see whether it cracks.'}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
