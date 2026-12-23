import { useMemo } from 'react'
import Select from '../../ui/Select'
import { friendlyElementName } from './miningUtils'

// The rock to crack (UX overhaul plan 37): the deposit a player scanned, then
// optionally its dominant element to pick one variant. Kit selects.

// Short friendly labels for the rock_type column, used to disambiguate
// variants that would otherwise produce a colliding element label.
const ROCK_TYPE_SHORT = {
  asteroid_ship: 'Asteroid',
  surface_ship: 'Surface',
  fps: 'Hand',
  ground_vehicle: 'Vehicle',
}

export default function DepositPicker({ compositions, value, onChange }) {
  const depositNames = useMemo(() => {
    const s = new Set()
    for (const c of compositions ?? []) {
      if (c.deposit_name) s.add(c.deposit_name)
    }
    return [...s].sort()
  }, [compositions])

  const dominantElementOptions = useMemo(() => {
    if (!value?.depositName) return []
    // class_name is the stable CIG identifier (e.g. "Asteroid_CType_Iron").
    // `name` may be the localized deposit display string and won't carry the
    // element suffix — match on class_name, not the localized name.
    const raw = (compositions ?? [])
      .filter((c) => c.deposit_name === value.depositName)
      .map((c) => {
        const m = c.class_name?.match(/_([A-Za-z][a-z]+)$/)
        return { uuid: c.uuid, element: m ? m[1] : null, rock_type: c.rock_type }
      })
      .filter((o) => o.element)

    // Two variants with the same element label (Iron (Ore) is both an asteroid
    // and a surface rock) get the rock type added; single ones stay bare.
    const counts = new Map()
    for (const o of raw) counts.set(o.element, (counts.get(o.element) || 0) + 1)
    return raw.map((o) => {
      const base = friendlyElementName(o.element)
      const ctx = ROCK_TYPE_SHORT[o.rock_type] ?? o.rock_type
      return { value: o.uuid, label: counts.get(o.element) > 1 && ctx ? `${base} (${ctx})` : base }
    })
  }, [compositions, value?.depositName])

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Select
        label="Rock"
        value={value?.depositName ?? ''}
        onChange={(name) => onChange({ depositName: name || null, compositionUuid: null })}
        options={[{ value: '', label: 'Choose the rock you scanned' }, ...depositNames.map((n) => ({ value: n, label: n }))]}
        className="w-full"
      />
      {value?.depositName && (
        <Select
          label="Dominant element (optional)"
          value={value.compositionUuid ?? ''}
          onChange={(uuid) => onChange({ ...value, compositionUuid: uuid || null })}
          options={[{ value: '', label: 'Any variant' }, ...dominantElementOptions]}
          className="w-full"
        />
      )}
    </div>
  )
}
