import { useId } from 'react'
import { focusRing } from './focusRing'

// One choice from a short list where each choice needs a line of explanation
// (UX overhaul plan 52): native radios in a fieldset, each a card whose whole
// row is the target. For two to five bare words, use Segmented instead.
// options: [{ value, label, description, preview, previewStyle }]; preview is
// an optional sample line drawn with previewStyle (a font, say). A value of
// null is sent to the input as '' and handed back to onChange as null.
export default function RadioList({ legend, hideLegend = false, name, options, value, onChange, className = '' }) {
  const base = useId()
  return (
    <fieldset className={`space-y-2 ${className}`}>
      <legend className={hideLegend ? 'sr-only' : 'mb-2 text-sm text-ink-muted'}>{legend}</legend>
      {options.map((o, i) => {
        const checked = o.value === value
        const labelId = `${base}-l${i}`
        const descId = o.description ? `${base}-d${i}` : undefined
        return (
          <label
            key={o.value ?? '∅'}
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${checked ? 'border-ink bg-surface-raised' : 'border-line bg-surface-card hover:bg-surface-raised'}`}
          >
            <input
              type="radio"
              name={name}
              value={o.value ?? ''}
              checked={checked}
              onChange={() => onChange(o.value)}
              aria-labelledby={labelId}
              aria-describedby={descId}
              className={`mt-1 h-5 w-5 shrink-0 cursor-pointer accent-accent ${focusRing}`}
            />
            <span className="min-w-0 space-y-1">
              <span id={labelId} className="block text-base text-ink">{o.label}</span>
              {o.description && <span id={descId} className="block text-sm text-ink-muted">{o.description}</span>}
              {o.preview && <span aria-hidden="true" className="block text-base text-ink" style={o.previewStyle}>{o.preview}</span>}
            </span>
          </label>
        )
      })}
    </fieldset>
  )
}
