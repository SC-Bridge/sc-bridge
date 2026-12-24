import { useEffect, useMemo, useState } from 'react'
import { useShips, useRsiAccounts, useStatus, addIngameShip } from '../hooks/useAPI'
import useAccountFilter from '../hooks/useAccountFilter'
import { accountName } from '../lib/accounts'
import Button from '../ui/Button'
import Dialog from '../ui/Dialog'
import ErrorState from '../ui/ErrorState'
import LoadingState from '../ui/LoadingState'
import SearchField from '../ui/SearchField'
import Select from '../ui/Select'

/**
 * Add ships bought in game with aUEC (UX overhaul plan 41, on the kit
 * Dialog). Search the ship list and add as many as needed: the dialog stays
 * open, since a wipe often means buying a handful again. Each add is saved
 * with source 'ingame'. With two or more RSI accounts the player picks which
 * account it goes on.
 */
export default function AddIngameShipModal({ onClose, onAdded }) {
  const { data: ships, loading: shipsLoading, error: shipsError, refetch: refetchShips } = useShips()
  const { data: appStatus } = useStatus()
  const { data: accountsData } = useRsiAccounts({ skip: !appStatus?.features?.multiAccount })
  const accounts = accountsData?.accounts
  const accountFilter = useAccountFilter(accounts)
  const defaultAccountId = useMemo(() => {
    if (!accountFilter.active) return undefined
    if (accountFilter.selectedIds.size === 1) return [...accountFilter.selectedIds][0]
    return (accounts.find((a) => a.is_primary) ?? accounts[0]).id
  }, [accountFilter.active, accountFilter.selectedIds, accounts])
  const [pickedAccount, setPickedAccount] = useState(null)
  const accountId = pickedAccount ?? defaultAccountId
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(null)
  const [added, setAdded] = useState({}) // vehicle_id → how many added while the dialog is open
  const [error, setError] = useState(null)

  const results = useMemo(() => {
    const list = (ships || []).filter((s) => s.id && s.name)
    const q = query.trim().toLowerCase()
    const found = q ? list.filter((s) => `${s.name} ${s.manufacturer_name || ''}`.toLowerCase().includes(q)) : list
    return found.slice(0, 60)
  }, [ships, query])

  useEffect(() => { if (shipsError) console.error('[fleet] the ship list did not load', shipsError) }, [shipsError])

  async function handleAdd(ship) {
    setError(null)
    setAdding(ship.id)
    try {
      await addIngameShip(ship.id, undefined, accountId)
      setAdded((a) => ({ ...a, [ship.id]: (a[ship.id] || 0) + 1 }))
      onAdded?.()
    } catch (e) {
      console.error('[fleet] adding the in-game ship failed', e)
      setError(`${ship.name} wasn't added. Try again.`)
    } finally {
      setAdding(null)
    }
  }

  return (
    <Dialog
      title="Add In-Game ship"
      description="Ships bought with aUEC. They stay through hangar syncs and can be cleared after a wipe."
      open
      onOpenChange={(open) => { if (!open) onClose() }}
      sheetOnPhone
    >
      <div className="space-y-4">
        <SearchField label="Search ships" value={query} onChange={setQuery} autoFocus />
        {accountFilter.active && (
          <Select
            label="Account"
            value={String(accountId)}
            onChange={(v) => setPickedAccount(Number(v))}
            options={accounts.map((a) => ({ value: String(a.id), label: accountName(a) }))}
            className="w-full"
          />
        )}
        {error && <p role="alert" className="text-base text-ink">{error}</p>}
        {shipsError ? (
          <ErrorState title="The ship list didn't load" description="Check your connection and try again." onRetry={refetchShips} />
        ) : !ships && shipsLoading !== false ? (
          <LoadingState label="Loading ships" />
        ) : results.length === 0 ? (
          <p className="text-base text-ink-muted">{query.trim() ? `No ship matches “${query}”.` : 'No ships to choose from.'}</p>
        ) : (
          <ul aria-label="Ships" className="divide-y divide-line">
            {results.map((ship) => {
              const count = added[ship.id] || 0
              const detail = [ship.manufacturer_name, ship.focus, ship.size_label].filter(Boolean).join(', ')
              return (
                <li key={ship.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base text-ink">{ship.name}</p>
                    {detail && <p className="truncate text-sm text-ink-muted">{detail}</p>}
                  </div>
                  {count > 0 && <p role="status" className="text-sm text-ink">Added{count > 1 ? ` ${count} times` : ''}</p>}
                  <Button variant="secondary" onClick={() => handleAdd(ship)} disabled={adding === ship.id} aria-label={`Add ${ship.name}`}>
                    Add
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
        <div className="flex justify-end">
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    </Dialog>
  )
}
