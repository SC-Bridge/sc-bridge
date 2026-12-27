import { useState } from 'react'
import { Link } from 'react-router-dom'
import Section from '../Settings/Section'
import Button from '../../ui/Button'
import TextField from '../../ui/TextField'
import Tag from '../../ui/Tag'
import Dialog from '../../ui/Dialog'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { focusRing } from '../../ui/focusRing'
import { useRsiAccounts, updateRsiAccount, deleteRsiAccount } from '../../hooks/useAPI'
import { accountName, accountColor, ACCOUNT_COLORS } from '../../lib/accounts'
import { Message, failed } from './accountParts'

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

// The RSI accounts synced into this SC Bridge account (multiAccount flag).
export default function RsiAccountsSection() {
  const { data, loading, error: loadError, refetch } = useRsiAccounts()
  const [editingId, setEditingId] = useState(null)
  const [labelDraft, setLabelDraft] = useState('')
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const accounts = data?.accounts || []
  const palette = data?.palette || ACCOUNT_COLORS

  const run = async (fn) => {
    setBusy(true)
    setResult(null)
    try {
      await fn()
      refetch()
    } catch (err) {
      setResult(failed(err, 'That didn’t work. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  const saveLabel = (a) => run(async () => {
    await updateRsiAccount(a.id, { label: labelDraft.trim() })
    setEditingId(null)
  })

  const confirmDelete = () => {
    const target = deleting
    setDeleting(null)
    return run(() => deleteRsiAccount(target.id))
  }

  return (
    <Section
      id="rsi-accounts"
      title="RSI accounts"
      description="Each RSI account you sync keeps its own ships and pledges. The colour marks its ships across SC Bridge."
    >
      {loadError && <ErrorState title="Your RSI accounts didn’t load" description={String(loadError)} onRetry={refetch} />}
      {loading && !data && <LoadingState label="Loading your RSI accounts" />}
      {!loading && !loadError && accounts.length === 0 && (
        <p className="text-base text-ink-muted">
          No RSI accounts yet. <Link to="/sync-import" className={`rounded text-ink underline underline-offset-2 hover:no-underline ${focusRing}`}>Sync your hangar</Link> with the extension to add one.
        </p>
      )}
      <ul className="space-y-3">
        {accounts.map((a, index) => {
          const colour = accountColor(a, index)
          return (
            <li key={a.id} className="space-y-3 rounded-lg border border-line bg-surface-raised p-4">
              {editingId === a.id ? (
                <form onSubmit={(e) => { e.preventDefault(); saveLabel(a) }} className="flex flex-wrap items-end gap-2">
                  <TextField label="Account name" value={labelDraft} maxLength={40} onChange={setLabelDraft} className="w-full max-w-xs" />
                  <Button type="submit" disabled={busy}>Save</Button>
                  <Button variant="quiet" onClick={() => setEditingId(null)}>Cancel</Button>
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: colour }} />
                  <span className="font-wide text-lg font-semibold text-ink">{accountName(a)}</span>
                  {a.is_primary && <Tag strong>Primary</Tag>}
                  {a.is_placeholder && <Tag title="Synced without account info">Imported</Tag>}
                  {!a.is_placeholder && !a.verified && <Tag>Not verified</Tag>}
                </div>
              )}
              <p className="text-base text-ink-muted">
                {a.rsi_handle ? `@${a.rsi_handle}: ` : ''}{plural(a.ship_count, 'ship', 'ships')} and {plural(a.pledge_count, 'pledge', 'pledges')}
              </p>
              <fieldset>
                <legend className="mb-1 text-sm text-ink-muted">Colour</legend>
                <div className="flex flex-wrap gap-1">
                  {palette.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={c}
                      aria-pressed={colour === c}
                      disabled={busy}
                      onClick={() => run(() => updateRsiAccount(a.id, { color: c }))}
                      className={`flex h-11 w-11 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-7 w-7 rounded-full ${colour === c ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface-raised' : ''}`}
                        style={{ backgroundColor: c }}
                      />
                    </button>
                  ))}
                </div>
              </fieldset>
              {editingId !== a.id && (
                <div className="flex flex-wrap gap-2">
                  {!a.is_primary && (
                    <Button variant="secondary" disabled={busy} onClick={() => run(() => updateRsiAccount(a.id, { is_primary: true }))}>Set as primary</Button>
                  )}
                  <Button variant="secondary" onClick={() => { setEditingId(a.id); setLabelDraft(a.label || '') }}>Rename</Button>
                  <Button variant="secondary" onClick={() => setDeleting(a)}>Delete</Button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <Message result={result} />
      <Dialog
        open={!!deleting}
        onOpenChange={(o) => { if (!o) setDeleting(null) }}
        title="Delete this RSI account?"
        sheetOnPhone
      >
        {deleting && (
          <div className="space-y-4">
            <p className="text-base text-ink">
              Delete {accountName(deleting)} and its {plural(deleting.ship_count, 'ship', 'ships')}? This account’s ships, pledges, buy-backs and paints will be removed. This cannot be undone.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setDeleting(null)}>Keep it</Button>
              <Button onClick={confirmDelete}>Delete account</Button>
            </div>
          </div>
        )}
      </Dialog>
    </Section>
  )
}
