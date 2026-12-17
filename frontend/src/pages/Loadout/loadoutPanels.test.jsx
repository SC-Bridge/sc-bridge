import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react'
import PowerPips from './PowerPips'
import PaintsSection from './PaintsSection'
import LocationPlanner from './LocationPlanner'
import CartPanel from './CartPanel'
import rebuilt from '../../ui/rebuilt-files.json'

const api = vi.hoisted(() => ({
  equipFleetPaint: vi.fn(),
  removeLoadoutCartItem: vi.fn(),
  emptyLoadoutCart: vi.fn(),
  optimizeLoadoutCart: vi.fn(),
  updateLoadoutCartItem: vi.fn(),
}))

vi.mock('../../hooks/useAPI', () => ({
  useShipPaints: () => ({
    data: [
      { id: 1, name: 'Standard', is_default: 1 },
      { id: 2, name: 'Stormbringer' },
    ],
    loading: false,
  }),
  useOwnedPaints: () => ({ ownedSet: new Set([2]), ownedPaints: [{ paint_id: 2, rsi_account_id: null }], loading: false }),
  ...api,
}))

vi.mock('../../components/ItemImage', () => ({ default: ({ alt }) => <span>{alt}</span> }))

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset())
})

// A ship with a shield, a gun, two coolers, a radar and a quantum drive.
const COMPONENTS = [
  { port_type: 'shield' },
  { port_type: 'weapon' },
  { port_type: 'cooler' },
  { port_type: 'cooler' },
  { port_type: 'sensor' },
  { port_type: 'quantum_drive' },
]
const SHIP = { shield_pool_max: 3, weapon_pool_size: 4 }

describe('PowerPips', () => {
  it('shows one labelled power control per system, in game order', () => {
    render(<PowerPips components={COMPONENTS} ship={SHIP} />)
    const section = screen.getByRole('region', { name: 'Power' })
    expect(within(section).getByRole('heading', { level: 2, name: 'Power' })).toBeInTheDocument()
    const names = within(section).getAllByRole('slider').map((s) => s.getAttribute('aria-label'))
    expect(names).toEqual(['Weapons', 'Engines', 'Shields', 'Quantum drive', 'Radar', 'Life support', 'Cooler 1', 'Cooler 2'])
    expect(screen.getByRole('slider', { name: 'Weapons' })).toHaveAttribute('aria-valuenow', '4')
    expect(screen.getByRole('slider', { name: 'Weapons' })).toHaveAttribute('aria-valuemax', '4')
    expect(screen.getByText('21 of 35 pips in use')).toBeInTheDocument()
  })

  it('changes a system with the arrow keys and puts it back', () => {
    render(<PowerPips components={COMPONENTS} ship={SHIP} />)
    const engines = screen.getByRole('slider', { name: 'Engines' })
    fireEvent.keyDown(engines, { key: 'ArrowUp' })
    expect(engines).toHaveAttribute('aria-valuenow', '5')
    fireEvent.keyDown(engines, { key: 'ArrowDown' })
    fireEvent.keyDown(engines, { key: 'ArrowDown' })
    expect(engines).toHaveAttribute('aria-valuenow', '3')
    fireEvent.click(screen.getByRole('button', { name: 'Put back power' }))
    expect(engines).toHaveAttribute('aria-valuenow', '4')
    expect(screen.queryByRole('button', { name: 'Put back power' })).toBeNull()
  })

  it('switching to navigation turns off weapons and shields and powers the quantum drive', () => {
    render(<PowerPips components={COMPONENTS} ship={SHIP} />)
    expect(screen.getByRole('slider', { name: 'Quantum drive' })).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(screen.getByRole('radio', { name: 'Navigation' }))
    expect(screen.getByRole('slider', { name: 'Weapons' })).toHaveAttribute('aria-valuenow', '0')
    expect(screen.getByRole('slider', { name: 'Weapons' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('slider', { name: 'Shields' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('slider', { name: 'Quantum drive' })).toHaveAttribute('aria-valuenow', '1')
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Weapons' }), { key: 'ArrowUp' })
    expect(screen.getByRole('slider', { name: 'Weapons' })).toHaveAttribute('aria-valuenow', '0')
  })

  it('says the pips are a plan and do not change the totals', () => {
    render(<PowerPips components={COMPONENTS} ship={SHIP} />)
    expect(screen.getByText(/don't change the totals/)).toBeInTheDocument()
  })

  it('renders nothing for a ship with no parts', () => {
    const { container } = render(<PowerPips components={[]} ship={SHIP} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('PaintsSection', () => {
  it('lists the paints as buttons and marks the equipped one', () => {
    render(<PaintsSection shipSlug="x" fleetId={7} equippedPaintId={2} />)
    const section = screen.getByRole('region', { name: 'Paints' })
    expect(within(section).getByRole('heading', { level: 2, name: /Paints/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Stormbringer/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /Standard/ })).toHaveAttribute('aria-pressed', 'false')
    expect(within(screen.getByRole('button', { name: /Stormbringer/ })).getByText('Equipped')).toBeInTheDocument()
  })

  it('equips a paint and tells the page', async () => {
    api.equipFleetPaint.mockResolvedValue({ ok: true })
    const onEquipped = vi.fn()
    render(<PaintsSection shipSlug="x" fleetId={7} equippedPaintId={null} onEquipped={onEquipped} />)
    fireEvent.click(screen.getByRole('button', { name: /Stormbringer/ }))
    await waitFor(() => expect(onEquipped).toHaveBeenCalled())
    expect(api.equipFleetPaint).toHaveBeenCalledWith(7, 2)
  })

  it('shows a plain message, not the raw error, when equipping fails', async () => {
    api.equipFleetPaint.mockRejectedValue(new Error('HTTP 500: D1_ERROR boom'))
    render(<PaintsSection shipSlug="x" fleetId={7} equippedPaintId={null} />)
    fireEvent.click(screen.getByRole('button', { name: /Stormbringer/ }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't change the paint. Try again.")
    expect(alert).not.toHaveTextContent('D1_ERROR')
  })
})

const shop = (shop_name, buy_price, location_label = 'Area18') => ({ shop_name, buy_price, location_label })
const PLANNER_PARTS = [
  { name: 'CF-337 Panther Repeater', shops: [shop('Centermass', 9000), shop('Dumpers Depot', 9500)] },
  { name: 'CF-337 Panther Repeater', shops: [shop('Centermass', 9000)] },
  { name: 'FR-66', shops: [] },
]

describe('LocationPlanner', () => {
  it('opens to show where to buy each part, by shop', () => {
    render(<LocationPlanner components={PLANNER_PARTS} />)
    const toggle = screen.getByRole('button', { name: /Location Planner/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveTextContent('1 shop')
    expect(toggle).toHaveTextContent('18,000 aUEC')
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const centermass = screen.getByRole('heading', { level: 3, name: /Centermass/ })
    expect(centermass).toHaveTextContent('Area18')
    expect(screen.getByText('2 × CF-337 Panther Repeater')).toBeInTheDocument()
    expect(screen.getByText('9,000 aUEC each, 18,000 aUEC')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Not sold in shops' })).toBeInTheDocument()
    expect(screen.getByText('FR-66')).toBeInTheDocument()
  })

  it('renders nothing when no part has a name', () => {
    const { container } = render(<LocationPlanner components={[{ shops: [] }]} />)
    expect(container).toBeEmptyDOMElement()
  })
})

const CART = {
  items: [
    { id: 11, component_name: 'Attrition-3 Repeater', manufacturer_name: 'Hurston Dynamics', size: 3, quantity: 2, buy_price: 12000, shop_name: 'Centermass', shop_location: 'Area18', class_name: 'HRST_LaserRepeater_S3' },
    { id: 12, component_name: 'FR-66', size: 2, quantity: 1, buy_price: null, shop_name: null },
  ],
}

function renderCart(props = {}) {
  const refetchCart = vi.fn()
  render(<CartPanel open onOpenChange={() => {}} cartData={CART} cartLoading={false} refetchCart={refetchCart} {...props} />)
  return { refetchCart }
}

describe('CartPanel', () => {
  it('is a dialog that lists the cart by shop with a total', () => {
    renderCart()
    const dialog = screen.getByRole('dialog', { name: 'Cart' })
    expect(within(dialog).getByRole('heading', { level: 3, name: /Centermass/ })).toBeInTheDocument()
    expect(within(dialog).getByRole('heading', { level: 3, name: 'Not sold in shops' })).toBeInTheDocument()
    expect(within(dialog).getByText('Total').parentElement).toHaveTextContent('24,000 aUEC')
    expect(within(dialog).getByText('Not sold')).toBeInTheDocument()
  })

  it('renders nothing while closed', () => {
    render(<CartPanel open={false} onOpenChange={() => {}} cartData={CART} refetchCart={() => {}} />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('changes quantity and removes items with named buttons', async () => {
    api.updateLoadoutCartItem.mockResolvedValue({ ok: true })
    api.removeLoadoutCartItem.mockResolvedValue({ ok: true })
    const { refetchCart } = renderCart()
    fireEvent.click(screen.getByRole('button', { name: 'One more Attrition-3 Repeater' }))
    await waitFor(() => expect(api.updateLoadoutCartItem).toHaveBeenCalledWith(11, { quantity: 3 }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove FR-66' }))
    await waitFor(() => expect(api.removeLoadoutCartItem).toHaveBeenCalledWith(12))
    expect(refetchCart).toHaveBeenCalledTimes(2)
  })

  it('shows a plain message when a cart change fails', async () => {
    api.removeLoadoutCartItem.mockRejectedValue(new Error('HTTP 500 raw'))
    renderCart()
    fireEvent.click(screen.getByRole('button', { name: 'Remove FR-66' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't update the cart. Try again.")
    expect(alert).not.toHaveTextContent('raw')
  })

  it('keeps focus in place moving into and out of an item', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ shops: [] }) }))
    renderCart()
    fireEvent.click(screen.getByRole('button', { name: 'Where to buy FR-66' }))
    expect(screen.getByRole('button', { name: 'Back to cart' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Back to cart' }))
    expect(screen.getByRole('button', { name: 'Where to buy FR-66' })).toHaveFocus()
    vi.unstubAllGlobals()
  })

  it('leaves out a size the data does not have', () => {
    renderCart({ cartData: { items: [{ id: 1, component_name: 'Odd Part', size: null, quantity: 1, buy_price: 10, shop_name: 'Shop' }] } })
    expect(screen.getByRole('button', { name: 'Where to buy Odd Part' })).not.toHaveTextContent('Size')
  })

  it('says the cart is empty and offers no cart actions', () => {
    renderCart({ cartData: { items: [] } })
    expect(screen.getByText('Your cart is empty')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Find fewest shops' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Empty cart' })).toBeDisabled()
  })

  it('shows the shops for an item, and a retry when they fail to load', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({ ok: true, json: async () => ({ shops: [{ shop_name: 'Centermass', location_label: 'Area18', buy_price: 12000 }] }) })
    vi.stubGlobal('fetch', fetchMock)
    renderCart()
    fireEvent.click(screen.getByRole('button', { name: 'Where to buy Attrition-3 Repeater' }))
    expect(await screen.findByText("Couldn't load the shops")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('12,000 aUEC')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Back to cart' }))
    expect(screen.getByRole('button', { name: 'Remove FR-66' })).toBeInTheDocument()
    vi.unstubAllGlobals()
  })
})

describe('rebuilt files', () => {
  it('lists the 17b parts so the style guard checks them', () => {
    for (const f of ['PowerPips.jsx', 'PowerIcons.jsx', 'PaintsSection.jsx', 'LocationPlanner.jsx', 'CartPanel.jsx']) {
      expect(rebuilt).toContain(`src/pages/Loadout/${f}`)
    }
  })
})
