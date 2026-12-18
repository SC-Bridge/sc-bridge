import { useMemo, useState } from 'react'
import { useShopList, reportItemPrice } from '../../hooks/useAPI'
import Dialog from '../../ui/Dialog'
import SearchField from '../../ui/SearchField'
import TextField from '../../ui/TextField'
import Button from '../../ui/Button'
import { focusRing } from '../../ui/focusRing'

const MATCHES = 8

// A player's price for this item at a shop they have visited (issue 139). It is
// saved as reported by players and shown beside UEX and game prices.
export default function ReportPriceDialog({ uuid, itemName, open, onOpenChange, onSent }) {
  const { data: shops, loading } = useShopList()
  const [query, setQuery] = useState('')
  const [shop, setShop] = useState(null)
  const [buy, setBuy] = useState('')
  const [sell, setSell] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return (shops || [])
      .filter((s) => `${s.display_name || s.name} ${s.location_label || ''}`.toLowerCase().includes(q))
      .slice(0, MATCHES)
  }, [shops, query])

  const canSend = shop !== null && (buy !== '' || sell !== '') && !sending

  async function send() {
    setError(null)
    setSending(true)
    try {
      await reportItemPrice(uuid, {
        shopId: shop.id,
        buyPrice: buy === '' ? null : Number(buy),
        sellPrice: sell === '' ? null : Number(sell),
      })
      onSent?.()
      onOpenChange(false)
    } catch {
      setError("Your report wasn't sent. Try again.")
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog
      title="Report a price"
      description={`What ${itemName} costs at a shop you have visited.`}
      open={open}
      onOpenChange={onOpenChange}
      sheetOnPhone
    >
      <div className="mt-6 space-y-6">
        {shop ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line p-3">
            <p className="text-base text-ink">
              {shop.display_name || shop.name}
              {shop.location_label && <span className="text-ink-muted">, {shop.location_label}</span>}
            </p>
            <Button variant="quiet" onClick={() => { setShop(null); setQuery('') }}>Change shop</Button>
          </div>
        ) : (
          <div className="space-y-2">
            <SearchField
              label="Find a shop"
              placeholder={loading ? 'Loading shops' : 'Search by shop or place'}
              value={query}
              onChange={setQuery}
              disabled={loading}
            />
            {matches.length > 0 && (
              <ul aria-label="Matching shops" className="divide-y divide-line rounded-lg border border-line">
                {matches.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => { setShop(s); setQuery('') }}
                      className={`flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-surface-raised ${focusRing}`}
                    >
                      <span className="text-base text-ink">{s.display_name || s.name}</span>
                      {s.location_label && <span className="text-sm text-ink-muted">{s.location_label}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {query.trim() && !loading && matches.length === 0 && (
              <p className="text-sm text-ink-muted">No shop matches. Try the shop’s name or its place.</p>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Buy price" unit="aUEC" type="number" min="0" inputMode="numeric" value={buy} onChange={setBuy} />
          <TextField label="Sell price" unit="aUEC" type="number" min="0" inputMode="numeric" value={sell} onChange={setSell} />
        </div>

        {error && <p role="alert" className="text-base text-ink">{error}</p>}

        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="quiet" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={send} disabled={!canSend}>{sending ? 'Sending' : 'Send report'}</Button>
        </div>
      </div>
    </Dialog>
  )
}
