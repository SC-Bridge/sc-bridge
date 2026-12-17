import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react'
import ComponentPicker from './ComponentPicker'
import GadgetPicker from './GadgetPicker'
import Dialog from '../../ui/Dialog'
import rebuilt from '../../ui/rebuilt-files.json'

// UX overhaul plan 18: the part pickers.

const state = vi.hoisted(() => ({ data: null, loading: false, error: null, refetch: () => {}, head: null }))

vi.mock('../../hooks/useAPI', () => ({
  useCompatibleComponents: () => ({ data: state.data, loading: state.loading, error: state.error, refetch: state.refetch }),
  useHeadGadgets: () => ({ data: state.head }),
}))
vi.mock('../../hooks/useRenderVariants', () => ({
  useRenderVariants: () => ({ variants: [], loading: false, error: null }),
}))

const GUNS = {
  min_size: 2,
  max_size: 3,
  components: [
    { id: 1, uuid: 'panther', name: 'CF-337 Panther Repeater', manufacturer_name: 'Klaus & Werner', type: 'WeaponGun', size: 3, grade: 1, dps: 545.6, damage_per_shot: 43.7, damage_type: 'Energy', is_stock: 1, shops: [{ shop_name: 'Centermass', buy_price: 8550 }] },
    { id: 2, uuid: 'mantis', name: 'Mantis GT-220 Gatling', manufacturer_name: 'Gallenson Tactical Systems', type: 'WeaponGun', size: 3, grade: 1, dps: 853.3, damage_per_shot: 32, damage_type: 'Ballistic', shops: [] },
    { id: 3, uuid: 'attrition2', name: 'Attrition-2 Repeater', manufacturer_name: 'Hurston Dynamics', type: 'WeaponGun', size: 2, grade: 1, dps: 300, damage_type: 'Energy', in_collection: 1 },
  ],
}

function renderPicker(props = {}) {
  const handlers = { onSelect: vi.fn(), onAddToCart: vi.fn().mockResolvedValue(), onClose: vi.fn() }
  render(<ComponentPicker slug="aegs-gladius" portId={10} portType="weapon" currentOverride={null} {...handlers} {...props} />)
  return handlers
}

beforeEach(() => {
  state.data = GUNS
  state.loading = false
  state.error = null
  state.refetch = vi.fn()
})

describe('ComponentPicker', () => {
  it('opens as a dialog naming the slot and how many parts fit', () => {
    renderPicker()
    const dialog = screen.getByRole('dialog', { name: 'Choose a weapon' })
    expect(dialog).toHaveTextContent('Size 2–3, 3 parts fit')
  })

  it('lists the parts of the largest size first, sorted by DPS, with their key numbers', () => {
    renderPicker()
    const choices = screen.getAllByRole('button', { name: /^Choose / })
    expect(choices.map((b) => b.getAttribute('aria-label'))).toEqual(['Choose Mantis GT-220 Gatling', 'Choose CF-337 Panther Repeater'])
    const panther = screen.getByRole('listitem', { name: 'CF-337 Panther Repeater' })
    expect(panther).toHaveTextContent('545.6')
    expect(panther).toHaveTextContent('Equipped')
    expect(panther).toHaveTextContent('Default')
    expect(panther).toHaveTextContent('8,550 aUEC')
    expect(screen.getByRole('listitem', { name: 'Mantis GT-220 Gatling' })).toHaveTextContent('Not sold')
    expect(screen.getByText('2 of 3 shown')).toBeInTheDocument()
  })

  it('marks the override as equipped instead of the stock part', () => {
    renderPicker({ currentOverride: { component_uuid: 'mantis' } })
    expect(screen.getByRole('listitem', { name: 'Mantis GT-220 Gatling' })).toHaveTextContent('Equipped')
    expect(screen.getByRole('listitem', { name: 'CF-337 Panther Repeater' })).not.toHaveTextContent('Equipped')
  })

  it('chooses a part with one click', () => {
    const { onSelect } = renderPicker()
    fireEvent.click(screen.getByRole('button', { name: 'Choose Mantis GT-220 Gatling' }))
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ uuid: 'mantis' }))
  })

  it('shows smaller sizes, filters by text and sorts by another column', () => {
    renderPicker()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show smaller sizes' }))
    expect(screen.getByText('3 of 3 shown')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox', { name: 'Sort by' }), { target: { value: 'name:asc' } })
    expect(screen.getAllByRole('button', { name: /^Choose / })[0]).toHaveAccessibleName('Choose Attrition-2 Repeater')
    expect(screen.getByRole('listitem', { name: 'Attrition-2 Repeater' })).toHaveTextContent('In your collection')
    fireEvent.change(screen.getByRole('searchbox', { name: 'Filter by name or maker' }), { target: { value: 'klaus' } })
    expect(screen.getByText('1 of 3 shown')).toBeInTheDocument()
  })

  it('sorts from a column heading on wide screens', () => {
    renderPicker()
    fireEvent.click(screen.getByRole('button', { name: 'Sort by DPS' }))
    expect(screen.getAllByRole('button', { name: /^Choose / })[0]).toHaveAccessibleName('Choose CF-337 Panther Repeater')
  })

  it('offers a way out when the filters hide everything', () => {
    renderPicker()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Filter by name or maker' }), { target: { value: 'zzz' } })
    expect(screen.getByText('Nothing matches these filters')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByText('2 of 3 shown')).toBeInTheDocument()
  })

  it('adds a part to the cart and says so', async () => {
    const { onAddToCart, onSelect } = renderPicker()
    fireEvent.click(screen.getByRole('button', { name: 'Add Mantis GT-220 Gatling to cart' }))
    expect(onAddToCart).toHaveBeenCalledWith(expect.objectContaining({ uuid: 'mantis' }))
    expect(await screen.findByText('Added Mantis GT-220 Gatling to the cart.')).toBeInTheDocument()
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('says plainly when adding to the cart fails', async () => {
    renderPicker({ onAddToCart: vi.fn().mockRejectedValue(new Error('HTTP 500 raw')) })
    fireEvent.click(screen.getByRole('button', { name: 'Add Mantis GT-220 Gatling to cart' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't add Mantis GT-220 Gatling to the cart. Try again.")
    expect(alert).not.toHaveTextContent('raw')
  })

  it('shows a loading state, then an error with retry', () => {
    state.data = null
    state.loading = true
    const { unmount } = render(<ComponentPicker slug="s" portId={1} portType="weapon" onSelect={() => {}} onAddToCart={() => {}} onClose={() => {}} />)
    expect(within(screen.getByRole('dialog')).getByRole('status')).toBeInTheDocument()
    unmount()
    state.loading = false
    state.error = 'HTTP 500: boom'
    renderPicker()
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('alert')).toHaveTextContent("Couldn't load the parts for this slot")
    expect(dialog).not.toHaveTextContent('boom')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Try again' }))
    expect(state.refetch).toHaveBeenCalled()
  })

  it('says so when nothing fits the slot', () => {
    state.data = { min_size: 1, max_size: 1, components: [] }
    renderPicker()
    expect(screen.getByText('No parts fit this slot')).toBeInTheDocument()
  })

  it('closes from the Close button', () => {
    const { onClose } = renderPicker()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('never shows undefined or NaN', () => {
    state.data = { min_size: 3, max_size: 3, components: [{ id: 9, uuid: 'x', name: 'Bare Gun', type: 'WeaponGun', size: 3 }] }
    renderPicker()
    expect(screen.getByRole('dialog').textContent).not.toMatch(/undefined|NaN|null/)
  })
})

const MODULES = [
  { uuid: 'lm-brandt', name: 'Brandt Module', size: 1, price: 2138, damage_multiplier: 1.15, mod_resistance: 0.1 },
  { uuid: 'lm-focus', name: 'Focus Module', size: 1, price: null, damage_multiplier: 1, mod_optimal_window_size: 0.2 },
]

describe('GadgetPicker', () => {
  it('is a dialog of choices with the installed one pressed', () => {
    render(<GadgetPicker slotLabel="Arbor MH2, slot 1" kind="mining" compatible={MODULES} installedUuid="lm-brandt" onSelect={() => {}} onClose={() => {}} />)
    const dialog = screen.getByRole('dialog', { name: 'Choose a mining module' })
    expect(dialog).toHaveTextContent('Arbor MH2, slot 1. 2 fit.')
    expect(screen.getByRole('button', { name: /Brandt Module/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /Leave empty/ })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: /Brandt Module/ })).toHaveTextContent('Power ×1.15')
    expect(screen.getByRole('button', { name: /Brandt Module/ })).toHaveTextContent('Resistance +10%')
    expect(screen.getByRole('button', { name: /Focus Module/ })).toHaveTextContent('Not sold')
  })

  it('names a salvage picker as such', () => {
    render(<GadgetPicker slotLabel="Head, slot 1" kind="salvage" compatible={[]} installedUuid={null} onSelect={() => {}} onClose={() => {}} />)
    expect(screen.getByRole('dialog', { name: 'Choose a salvage module' })).toBeInTheDocument()
    expect(screen.getByText('No modules fit this slot.')).toBeInTheDocument()
  })
})

describe('GadgetSlots combined effect', () => {
  it('says in words whether each change is better or worse', async () => {
    const { default: GadgetSlots } = await import('./GadgetSlots')
    state.head = { head_name: 'Arbor MH2', kind: 'mining', slots: [{ slot_index: 0, max_size: 1, compatible: MODULES }] }
    render(<GadgetSlots headUuid="h" portName="turret_1" selections={{ 'turret_1#0': 'lm-brandt' }} onSelect={() => {}} />)
    const effect = screen.getByText('With these modules').parentElement
    expect(effect).toHaveTextContent('Power×1.15(better)')
    expect(effect).toHaveTextContent('Resistance+10%')
    expect(screen.getByRole('button', { name: /Brandt Module/ })).toHaveAttribute('aria-haspopup', 'dialog')
  })
})

describe('module rows with a viewable render', () => {
  const WITH_RENDER = MODULES.map((m) => ({ ...m, render: { hash: m.uuid }, render_variants_kind: 'item', render_item_key: m.uuid }))
  const loadImages = () => document.querySelectorAll('img').forEach((img) => fireEvent.load(img))
  const nested = () => [...document.querySelectorAll('button')].filter((b) => b.parentElement.closest('button'))

  it('never puts the large-view button inside the choice button', () => {
    render(<GadgetPicker slotLabel="x" kind="mining" compatible={WITH_RENDER} installedUuid="lm-brandt" onSelect={() => {}} onClose={() => {}} />)
    loadImages()
    expect(screen.getAllByRole('button', { name: /^Open large view/ }).length).toBeGreaterThan(0)
    expect(nested()).toEqual([])
  })

  it('never puts the large-view button inside a slot row', async () => {
    const { default: GadgetSlots } = await import('./GadgetSlots')
    state.head = { head_name: 'Arbor MH2', kind: 'mining', slots: [{ slot_index: 0, max_size: 1, compatible: WITH_RENDER }] }
    render(<GadgetSlots headUuid="h" portName="p" selections={{ 'p#0': 'lm-brandt' }} onSelect={() => {}} />)
    loadImages()
    expect(screen.getAllByRole('button', { name: /^Open large view/ }).length).toBeGreaterThan(0)
    expect(nested()).toEqual([])
  })
})

describe('Dialog sizes', () => {
  it('opens wide on desktop and as a bottom sheet on phones when asked', () => {
    render(<Dialog title="Wide" open onOpenChange={() => {}} wide sheetOnPhone>Body</Dialog>)
    const cls = screen.getByRole('dialog', { name: 'Wide' }).className
    expect(cls).toContain('bottom-0')
    expect(cls).toContain('md:max-w-6xl')
    expect(cls).toContain('md:top-1/2')
  })

  it('keeps the centred default otherwise', () => {
    render(<Dialog title="Plain" open onOpenChange={() => {}}>Body</Dialog>)
    const cls = screen.getByRole('dialog', { name: 'Plain' }).className
    expect(cls).toContain('max-w-lg')
    expect(cls).not.toContain('bottom-0')
  })
})

describe('rebuilt files', () => {
  it('lists the picker files so the style guard checks them', () => {
    for (const f of ['ComponentPicker.jsx', 'GadgetPicker.jsx', 'GadgetSlots.jsx', 'pickerColumns.js']) {
      expect(rebuilt).toContain(`src/pages/Loadout/${f}`)
    }
  })
})
