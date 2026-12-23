import { useState, useEffect } from 'react'
import Slider from '../../ui/Slider'
import TextField from '../../ui/TextField'
import Button from '../../ui/Button'

// The rock's mass (UX overhaul plan 37, Gavin's call): the kit slider, usable
// by keyboard (arrows by step, Page Up and Down by ten steps) with its value
// shown as text, and a box to type the exact number off the scan HUD. A typed
// number commits on Enter or leaving the box, kept within min and max; text
// that is not a number puts the box back. Reset returns to the default.
export default function MassSlider({ value, min, max, step = 1, defaultValue, label, onChange }) {
  const [text, setText] = useState(String(value))
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    if (!editing) setText(String(value))
  }, [value, editing])

  const commit = () => {
    setEditing(false)
    const parsed = parseFloat(text.replace(/,/g, ''))
    if (Number.isFinite(parsed)) onChange(Math.max(min, Math.min(max, parsed)))
    else setText(String(value))
  }

  return (
    <div className="space-y-3">
      <Slider
        label={label}
        visibleLabel={label}
        value={value}
        min={min}
        max={max}
        step={step}
        bigStep={step * 10}
        onChange={(v) => onChange(v)}
      />
      <div className="flex flex-wrap items-end gap-3">
        <TextField
          label="Exact number"
          inputMode="decimal"
          value={editing ? text : String(value)}
          onChange={(v) => { setText(v); setEditing(true) }}
          onFocus={(e) => { setEditing(true); e.target.select() }}
          onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur() }}
          className="w-40"
        />
        {defaultValue != null && value !== defaultValue && (
          <Button variant="quiet" onClick={() => onChange(defaultValue)}>
            Reset to {defaultValue.toLocaleString('en-US')}
          </Button>
        )}
      </div>
    </div>
  )
}
