import { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import { Trash2, Minus, Plus, ChevronLeft } from 'lucide-react'
import { removeLoadoutCartItem, emptyLoadoutCart, optimizeLoadoutCart, updateLoadoutCartItem } from '../../hooks/useAPI'
import Sheet from '../../ui/Sheet'
import Button from '../../ui/Button'
import IconButton from '../../ui/IconButton'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { focusRing } from '../../ui/focusRing'

const API_BASE = import.meta.env.VITE_API_BASE || ''

const aUEC = (v) => `${Math.round(Number(v)).toLocaleString()} aUEC`
const lineTotal = (item) => (Number(item.buy_price) || 0) * (item.quantity || 1)

// Every shop that sells one cart item.
function ItemShops({ item, onBack }) {
  const [shops, setShops] = useState(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const backRef = useRef(null)

  useEffect(() => { backRef.current?.focus() }, [])

  useEffect(() => {
    if (!item.class_name) { setShops([]); return }
    let cancelled = false
    setShops(null)
    setFailed(false)
    fetch(`${API_BASE}/api/loadout/cart/shops?class_name=${encodeURIComponent(item.class_name)}`, { credentials: 'same-origin' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json()
      })
      .then((data) => { if (!cancelled) setShops(data.shops || []) })
      .catch((e) => {
        console.error('[loadout] cart item shops failed', e)
        if (!cancelled) setFailed(true)
      })
    return () => { cancelled = true }
  }, [item.class_name, attempt])

  const facts = [item.manufacturer_name, item.size != null ? `Size ${item.size}` : null, item.grade != null ? `Grade ${item.grade}` : null, item.type].filter(Boolean)

  let body
  if (failed) {
    body = <ErrorState title="Couldn't load the shops" description="Try again in a moment." onRetry={() => setAttempt((a) => a + 1)} />
  } else if (shops === null) {
    body = <LoadingState label="Loading shops" />
  } else if (shops.length === 0) {
    body = <p className="text-sm text-ink-muted">No shop sells this. It's ship stock or loot only.</p>
  } else {
    body = (
      <ul className="divide-y divide-line">
        {shops.map((shop, i) => (
          <li key={i} className="flex items-baseline justify-between gap-3 py-3 text-sm">
            <span>
              <span className="block text-ink">{shop.shop_name}</span>
              {shop.location_label && <span className="block text-ink-muted">{shop.location_label}</span>}
            </span>
            {shop.buy_price > 0 && <span className="shrink-0 text-ink">{aUEC(shop.buy_price)}</span>}
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <IconButton ref={backRef} label="Back to cart" icon={ChevronLeft} onClick={onBack} />
        <h3 className="text-base font-semibold text-ink">{item.component_name}</h3>
      </div>
      <p className="text-sm text-ink-muted">{facts.join(', ')}</p>
      {item.fleet_ship_name && <p className="text-sm text-ink-muted">For {item.fleet_custom_name || item.fleet_ship_name}</p>}
      <h4 className="text-sm font-semibold text-ink">Sold at</h4>
      {body}
    </div>
  )
}

function CartItem({ item, onOpen, onQuantity, onRemove, busy, focusOnMount }) {
  const openRef = useRef(null)
  useEffect(() => { if (focusOnMount) openRef.current?.focus() }, [focusOnMount])
  const name = item.component_name
  const facts = [item.manufacturer_name, item.size != null ? `Size ${item.size}` : null, item.fleet_ship_name ? `for ${item.fleet_custom_name || item.fleet_ship_name}` : null].filter(Boolean)
  return (
    <li className="space-y-2 py-3">
      <button
        ref={openRef}
        type="button"
        onClick={onOpen}
        aria-label={`Where to buy ${name}`}
        className={`block w-full rounded text-left hover:underline ${focusRing}`}
      >
        <span className="block text-sm text-ink">{name}</span>
        <span className="block text-sm text-ink-muted">{facts.join(', ')}</span>
      </button>
      <div className="flex items-center gap-1">
        <IconButton label={`One fewer ${name}`} icon={Minus} disabled={busy} onClick={() => onQuantity(item.quantity - 1)} />
        <span className="w-8 text-center text-sm text-ink" aria-label={`Quantity ${item.quantity}`}>{item.quantity}</span>
        <IconButton label={`One more ${name}`} icon={Plus} disabled={busy} onClick={() => onQuantity(item.quantity + 1)} />
        <span className="ml-auto text-sm text-ink">{item.buy_price ? aUEC(lineTotal(item)) : 'Not sold'}</span>
        <IconButton label={`Remove ${name}`} icon={Trash2} disabled={busy} onClick={onRemove} />
      </div>
    </li>
  )
}

// The loadout cart in a sheet, grouped by shop so it reads as a shopping route.
export default function CartPanel({ open, onOpenChange, cartData, cartLoading, refetchCart }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [detailItem, setDetailItem] = useState(null)
  // The item to give focus back to when leaving its shop list.
  const [returnTo, setReturnTo] = useState(null)

  const items = useMemo(() => cartData?.items || [], [cartData])
  const total = items.reduce((sum, item) => sum + lineTotal(item), 0)

  const byShop = useMemo(() => {
    const groups = new Map()
    for (const item of items) {
      const key = item.shop_name ? `${item.shop_name}|${item.shop_location || ''}` : ''
      if (!groups.has(key)) groups.set(key, { shop: item.shop_name || null, location: item.shop_location || null, items: [], subtotal: 0 })
      const g = groups.get(key)
      g.items.push(item)
      g.subtotal += lineTotal(item)
    }
    // Shops first, then the items no shop sells.
    return [...groups.values()].sort((a, b) => (a.shop ? 0 : 1) - (b.shop ? 0 : 1))
  }, [items])

  const run = useCallback(async (action) => {
    setBusy(true)
    setFailed(false)
    try {
      await action()
      refetchCart()
    } catch (e) {
      console.error('[loadout] cart change failed', e)
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }, [refetchCart])

  const changeQuantity = (item, qty) => run(() => (qty < 1 ? removeLoadoutCartItem(item.id) : updateLoadoutCartItem(item.id, { quantity: qty })))

  function handleOpenChange(next) {
    if (!next) setDetailItem(null)
    onOpenChange(next)
  }

  let body
  if (detailItem) {
    body = <ItemShops item={detailItem} onBack={() => { setReturnTo(detailItem.id); setDetailItem(null) }} />
  } else if (cartLoading && !cartData) {
    body = <LoadingState label="Loading the cart" />
  } else {
    body = (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={busy || items.length === 0} onClick={() => run(optimizeLoadoutCart)}>Find fewest shops</Button>
          <Button variant="quiet" disabled={busy || items.length === 0} onClick={() => run(emptyLoadoutCart)}>Empty cart</Button>
        </div>
        {failed && <p role="alert" className="text-sm text-ink">Couldn't update the cart. Try again.</p>}
        {items.length === 0 ? (
          <EmptyState title="Your cart is empty" description="Use the cart button on a part to add it." />
        ) : (
          <>
            {byShop.map((g) => (
              <div key={`${g.shop}|${g.location}`} className="border-t border-line pt-3">
                <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 text-base font-semibold text-ink">
                  <span>
                    {g.shop || 'Not sold in shops'}
                    {g.shop && g.location && <span className="font-normal text-ink-muted">, {g.location}</span>}
                  </span>
                  {g.subtotal > 0 && <span className="text-sm font-normal text-ink-muted">{aUEC(g.subtotal)}</span>}
                </h3>
                <ul className="divide-y divide-line">
                  {g.items.map((item) => (
                    <CartItem
                      key={item.id}
                      item={item}
                      busy={busy}
                      onOpen={() => { setReturnTo(null); setDetailItem(item) }}
                      focusOnMount={item.id === returnTo}
                      onQuantity={(qty) => changeQuantity(item, qty)}
                      onRemove={() => run(() => removeLoadoutCartItem(item.id))}
                    />
                  ))}
                </ul>
              </div>
            ))}
            <div className="flex items-baseline justify-between border-t border-line pt-3" data-cart-total>
              <span className="text-sm text-ink-muted">Total</span>
              <span className="text-lg font-semibold text-ink">{aUEC(total)}</span>
            </div>
          </>
        )}
      </div>
    )
  }

  return (
    <Sheet title="Cart" open={open} onOpenChange={handleOpenChange}>
      {body}
    </Sheet>
  )
}
