import Dialog from '../../ui/Dialog'
import Button from '../../ui/Button'
import { focusRing } from '../../ui/focusRing'

const accountName = (a) => a.label || a.rsi_handle || 'Imported hangar'

function ReasonLine({ mapping, accounts }) {
  if (mapping.reason === 'unknown') {
    return (
      <p className="text-base text-ink-muted">
        This sync is from <strong className="font-semibold text-ink">{mapping.identity?.handle || 'an unknown handle'}</strong>, which isn&apos;t one of your RSI accounts yet.
      </p>
    )
  }
  if (mapping.reason === 'partial') {
    const candidate = accounts.find((a) => a.id === mapping.candidate_id)
    return (
      <p className="text-base text-ink-muted">
        This looks like <strong className="font-semibold text-ink">{candidate ? accountName(candidate) : 'one of your accounts'}</strong>, but the handle or referral code has changed.
      </p>
    )
  }
  return (
    <p className="text-base text-ink-muted">
      Account Info was not included in this sync, so SC Bridge can&apos;t tell which account it is from.
    </p>
  )
}

// One choice: what it does, and a line under it.
function Choice({ onClick, children, note }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-11 w-full flex-col items-start rounded-lg border border-line bg-surface-card px-4 py-3 text-left hover:bg-surface-raised ${focusRing}`}
    >
      <span className="text-base text-ink">{children}</span>
      {note && <span className="mt-1 text-sm text-ink-muted">{note}</span>}
    </button>
  )
}

/**
 * Shown when the server answers 409 needs_mapping. `mapping` is that 409 body;
 * onResolve gets { mode: 'new' } or { mode: 'map', rsi_account_id }.
 */
export default function SyncMappingDialog({ mapping, onResolve, onCancel }) {
  if (!mapping) return null
  const accounts = mapping.accounts || []
  const noIdentity = mapping.reason === 'no_identity'
  // With no identity in the sync, only an account with a real identity can take it.
  const mappable = noIdentity ? accounts.filter((a) => !a.is_placeholder) : accounts
  const dead = noIdentity && mappable.length === 0
  const single = !dead && !mapping.can_add && accounts.length === 1

  const cancel = <Button variant="secondary" onClick={onCancel}>Cancel</Button>

  let title = 'Which RSI account is this?'
  let body
  if (dead) {
    body = (
      <>
        <p className="text-base text-ink-muted">
          Tick <strong className="font-semibold text-ink">Account Info</strong> in the sync options and sync again so SC Bridge can tell which account this is.
        </p>
        <div className="flex justify-end">{cancel}</div>
      </>
    )
  } else if (single) {
    const only = accounts[0]
    // With no identity we can't say the sync is from a different account.
    if (!noIdentity) title = 'This sync is for a different RSI account'
    body = (
      <div className="flex flex-wrap justify-end gap-3">
        {cancel}
        <Button onClick={() => onResolve({ mode: 'map', rsi_account_id: only.id })}>
          {`Replace ${accountName(only)}'s hangar`}
        </Button>
      </div>
    )
  } else {
    body = (
      <>
        <div className="space-y-2">
          {mapping.can_add && <Choice onClick={() => onResolve({ mode: 'new' })}>Add as a new account</Choice>}
          {mappable.map((a) => (
            <Choice
              key={a.id}
              onClick={() => onResolve({ mode: 'map', rsi_account_id: a.id })}
              note={`${a.overlap} of these pledges are already in this account`}
            >
              {`This is ${accountName(a)}`}
            </Choice>
          ))}
        </div>
        <div className="flex justify-end">{cancel}</div>
      </>
    )
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onCancel() }} title={title} sheetOnPhone>
      <div className="space-y-4">
        <ReasonLine mapping={mapping} accounts={accounts} />
        {body}
      </div>
    </Dialog>
  )
}
