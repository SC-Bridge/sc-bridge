import Slider from '../../ui/Slider'
import { isItemSlot } from './craftingUtils'
import { resourceLabel } from './blueprintFacts'

// One material's quality, 0 to 1000 (UX overhaul plan 25). The kit Slider is
// the only tab stop. A drag snaps to the quarter marks when it lands near one;
// the keyboard moves by exact steps, so it never snaps.
export const SNAP_POINTS = [0, 250, 500, 750, 1000]
const SNAP_THRESHOLD = 15

export function snapValue(raw) {
  for (const sp of SNAP_POINTS) {
    if (Math.abs(raw - sp) <= SNAP_THRESHOLD) return sp
  }
  return raw
}

export default function QualitySlider({ slot, value, onChange }) {
  const name = slot.name?.replace(/:\s*$/, '') || 'Material'
  return (
    <div role="group" aria-label={name} className="space-y-2 rounded-xl border border-line bg-surface-card p-4">
      <div>
        <p className="text-base font-semibold text-ink">{name}</p>
        <p className="text-sm text-ink-muted">
          <span>{resourceLabel(slot.resource_name) || 'Unknown material'}</span>
          {isItemSlot(slot) && (
            <>
              {', '}
              <span>Mineral</span>
            </>
          )}
        </p>
      </div>
      <Slider
        label={`Quality, ${name}`}
        visibleLabel="Quality"
        min={0}
        max={1000}
        bigStep={50}
        value={value}
        onChange={(v, how) => onChange(how === 'pointer' ? snapValue(v) : v)}
      />
    </div>
  )
}
