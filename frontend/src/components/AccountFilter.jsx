import React from 'react'
import { accountName, accountColor } from '../lib/accounts'
import { focusRing } from '../ui/focusRing'

// Showroom chips (UX overhaul plan 40), like the kit Pill but as checkboxes.
const BASE = `inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm transition-colors ${focusRing}`
const ON = 'border-ink bg-ink text-surface-page'
const OFF = 'border-line bg-surface-card text-ink hover:bg-surface-raised'

function Chip({ checked, onClick, children }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={onClick}
      className={`${BASE} ${checked ? ON : OFF}`}
    >
      {children}
    </button>
  )
}

/**
 * Multi-select chip bar: "All accounts" plus one checkbox chip per RSI account.
 * `filter` is the result of useAccountFilter; renders nothing unless it is active.
 */
export default function AccountFilter({ accounts, filter }) {
  if (!filter?.active || !accounts) return null
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by RSI account">
      <Chip checked={filter.isAll} onClick={filter.selectAll}>All accounts</Chip>
      {accounts.map((a, i) => (
        <Chip key={a.id} checked={filter.selectedIds.has(a.id)} onClick={() => filter.toggle(a.id)}>
          <span
            aria-hidden="true"
            className="h-3 w-3 shrink-0 rounded-full"
            style={{ backgroundColor: accountColor(a, i) }}
          />
          {accountName(a)}
        </Chip>
      ))}
    </div>
  )
}
