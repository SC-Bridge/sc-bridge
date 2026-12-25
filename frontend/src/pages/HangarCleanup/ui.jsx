import React, { useEffect, useState } from 'react'
import TextField from '../../ui/TextField'

/**
 * Dollar box that commits on leaving it or Enter, not on every keystroke, so
 * typing "1" on the way to "120" doesn't save $1.00. Empty commits null.
 * label may be a node (a visible word with the rest for screen readers only).
 */
export function MoneyInput({ cents, onCommit, label, placeholder = 'Price', className = '' }) {
  const toText = (c) => (c == null ? '' : (c / 100).toFixed(2))
  const [text, setText] = useState(toText(cents))
  useEffect(() => { setText(toText(cents)) }, [cents])
  const commit = () => {
    const v = parseFloat(text)
    const next = text.trim() === '' || !Number.isFinite(v) || v < 0 ? null : Math.round(v * 100)
    if (next !== cents) onCommit(next)
  }
  return (
    <TextField
      label={label}
      value={text}
      onChange={setText}
      type="number"
      min="0"
      step="0.01"
      inputMode="decimal"
      placeholder={placeholder}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
      className={`w-40 ${className}`}
    />
  )
}

export const DECISIONS = [
  ['', 'Undecided'],
  ['keep', 'Keep'],
  ['melt', 'Melt'],
  ['melt-ig', 'Melt, buy in-game'],
  ['iae', 'Melt, rebuy at IAE (10-yr)'],
  ['iae-remelt', 'Melt, rebuy at IAE, remelt for buyback token'],
  ['ins', 'Upgrade insurance'],
  ['review', 'Review later'],
]

/** "1 pledge", "2 pledges". */
export const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

/** A panel on the page: rounded, on the card surface. */
export const PANEL = 'rounded-xl border border-line bg-surface-card'
