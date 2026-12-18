// Item Source is the slot picker (UX overhaul plan 27): it lists what fits the
// chosen slot, with key numbers, sort and filters, like the ship part picker.
// It replaces the old type tabs and pills, whose tests lived here before.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { DndContext } from '@dnd-kit/core'
import ItemSource from './ItemSource'

const RIFLE = { uuid: 'w1', name: 'behr rifle', sub_type: 'rifle', manufacturer_name: 'Behring', render_item_key: 'behr_rifle_01',
  base_stats: { item_name: 'P4-AR Rifle', dps: 220, damage: 22, rounds_per_minute: 600, effective_range: 80, damage_type: 'Ballistic',
    attachment_ports: [{ port_type: 'IronSight', size_min: 1, size_max: 2 }] } }
const SMG = { uuid: 'w2', name: 'c54', sub_type: 'smg', manufacturer_name: 'Gemini',
  base_stats: { item_name: 'C54 SMG', dps: 175, damage: 15, rounds_per_minute: 700, effective_range: 40, damage_type: 'Energy' } }
const CORE = { uuid: 'a1', name: 'core', manufacturer_name: 'CDS', base_stats: { item_name: 'Marauder Core', armour_slot: 'core', armour_weight: 'Heavy', resist_physical: 0.6 } }
const CORE_LIGHT = { uuid: 'a3', name: 'core2', manufacturer_name: 'RRS', base_stats: { item_name: 'Pembroke Core', armour_slot: 'core', armour_weight: 'Light', resist_physical: 0.9 } }
const ARMS = { uuid: 'a2', name: 'arms', base_stats: { item_name: 'ADP Arms', armour_slot: 'arms', armour_weight: 'Medium' } }
const OPTIC = { uuid: 'o1', name: 'Tarsus Scope', slot: 'optic', attach_port_type: 'IronSight', attach_size: 1, zoom_scale: 4 }
const BARREL = { uuid: 'b1', name: 'Comp', slot: 'barrel', attach_port_type: 'Barrel', attach_size: 1 }
const MAGS = [
  { uuid: 'm1', name: 'P4-AR Magazine', magazine_capacity: 30, fits_class: 'behr_rifle_01' },
  { uuid: 'm2', name: 'Other Magazine', magazine_capacity: 40, fits_class: 'other_01' },
]

function setup(props = {}) {
  const onChoose = vi.fn()
  render(
    <DndContext>
      <ItemSource
        slotKey="primary"
        weapon={RIFLE}
        weapons={[RIFLE, SMG]}
        armours={[CORE, CORE_LIGHT, ARMS]}
        attachments={[OPTIC, BARREL]}
        builds={[{ id: 5, kind: 'weapon', name: 'Long range', item_uuid: 'w1', weaponName: 'P4-AR Rifle', config: { qualities: { 0: 900 } } }]}
        armourBuilds={[]}
        utility={[{ uuid: 'u1', name: 'MK-4 Frag Grenade', util_slot: 'throwable' }, { uuid: 'u2', name: 'MedPen', util_slot: 'medical' }]}
        knives={[{ uuid: 'k1', name: 'Combat Knife', util_slot: 'knife' }]}
        magazines={MAGS}
        ownership={{ owned: new Set(['w1']), wishlisted: new Set(['w2']) }}
        equipped={{ itemUuid: 'w1', buildId: null }}
        onChoose={onChoose}
        {...props}
      />
    </DndContext>,
  )
  return { onChoose }
}

const rowNames = (list) => within(list).getAllByRole('listitem').map((li) => li.getAttribute('aria-label'))

describe('ItemSource picker', () => {
  it('names what it is choosing and how many fit', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'Choose a weapon for Primary' })).toBeInTheDocument()
    expect(screen.getByText('3 fit')).toBeInTheDocument()
  })

  it('lists the weapons with their key numbers, highest DPS first', () => {
    setup()
    const list = screen.getByRole('list', { name: 'Everything that fits' })
    expect(rowNames(list)).toEqual(['P4-AR Rifle', 'C54 SMG'])
    const rifle = within(list).getByRole('listitem', { name: 'P4-AR Rifle' })
    expect(rifle).toHaveTextContent('DPS 220')
    expect(rifle).toHaveTextContent('Fire rate 600 RPM')
    expect(rifle).toHaveTextContent('Range 80 m')
    expect(rifle).toHaveTextContent('Behring')
    expect(rifle).not.toHaveTextContent(/NaN|undefined/)
  })

  it('says which item is equipped, owned or on the wishlist', () => {
    setup()
    const list = screen.getByRole('list', { name: 'Everything that fits' })
    const rifle = within(list).getByRole('listitem', { name: 'P4-AR Rifle' })
    expect(rifle).toHaveTextContent('Equipped')
    expect(rifle).toHaveTextContent('Owned')
    expect(within(list).getByRole('listitem', { name: 'C54 SMG' })).toHaveTextContent('On your wishlist')
  })

  it('lists the player\'s designs for the slot apart from the catalogue', () => {
    setup()
    const designs = screen.getByRole('list', { name: 'Your designs' })
    expect(rowNames(designs)).toEqual(['Long range'])
    expect(designs).toHaveTextContent('Your design of the P4-AR Rifle')
  })

  it('reports the chosen item', () => {
    const { onChoose } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Choose C54 SMG' }))
    expect(onChoose).toHaveBeenCalledWith(expect.objectContaining({ name: 'C54 SMG', payload: { kind: 'weapon', weapon: SMG } }))
  })

  it('sorts by the chosen number', () => {
    setup()
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'dps:asc' } })
    expect(rowNames(screen.getByRole('list', { name: 'Everything that fits' }))).toEqual(['C54 SMG', 'P4-AR Rifle'])
  })

  it('filters by name, maker and damage type, and can clear the filters', () => {
    setup()
    fireEvent.change(screen.getByLabelText('Filter by name or maker'), { target: { value: 'gemini' } })
    expect(rowNames(screen.getByRole('list', { name: 'Everything that fits' }))).toEqual(['C54 SMG'])
    expect(screen.getByText('1 of 3 shown')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Filter by name or maker'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Damage type'), { target: { value: 'Energy' } })
    expect(rowNames(screen.getByRole('list', { name: 'Everything that fits' }))).toEqual(['C54 SMG'])

    fireEvent.change(screen.getByLabelText('Filter by name or maker'), { target: { value: 'zzz' } })
    expect(screen.getByRole('heading', { name: 'Nothing matches these filters' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(rowNames(screen.getByRole('list', { name: 'Everything that fits' }))).toEqual(['P4-AR Rifle', 'C54 SMG'])
  })

  it('lists the attachments the weapon on the bench can take', () => {
    const { onChoose } = setup()
    const list = screen.getByRole('list', { name: 'Attachments for the P4-AR Rifle' })
    expect(rowNames(list)).toEqual(['Tarsus Scope'])
    expect(list).toHaveTextContent('Zoom 4x')
    fireEvent.click(within(list).getByRole('button', { name: 'Choose Tarsus Scope' }))
    expect(onChoose).toHaveBeenCalledWith(expect.objectContaining({ payload: { kind: 'attachment', attachment: OPTIC } }))
  })

  it('lists only the chosen armour piece, with weight as a filter', () => {
    setup({ slotKey: 'core', weapon: CORE, equipped: null })
    expect(screen.getByRole('heading', { name: 'Choose core armour for Core' })).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Everything that fits' })
    expect(rowNames(list)).toEqual(['Marauder Core', 'Pembroke Core'])
    expect(list).toHaveTextContent('Physical 40%')
    fireEvent.change(screen.getByLabelText('Weight'), { target: { value: 'Light' } })
    expect(rowNames(screen.getByRole('list', { name: 'Everything that fits' }))).toEqual(['Pembroke Core'])
    expect(screen.queryByRole('list', { name: /Attachments/ })).not.toBeInTheDocument()
  })

  it('lists grenades for a grenade slot', () => {
    setup({ slotKey: 'grenade_2', weapon: null })
    expect(screen.getByRole('heading', { name: 'Choose a grenade for Grenade 2' })).toBeInTheDocument()
    expect(rowNames(screen.getByRole('list', { name: 'Everything that fits' }))).toEqual(['MK-4 Frag Grenade'])
  })

  it('keeps magazines to the weapons in the loadout until asked for all', () => {
    setup({ slotKey: 'mag_1', weapon: null, loadoutWeaponClasses: new Set(['behr_rifle_01']) })
    const only = screen.getByLabelText('Only magazines for your weapons')
    expect(only).toBeChecked()
    expect(rowNames(screen.getByRole('list', { name: 'Everything that fits' }))).toEqual(['P4-AR Magazine'])
    expect(screen.getByText('Fits the P4-AR Rifle')).toBeInTheDocument()
    fireEvent.click(only)
    expect(rowNames(screen.getByRole('list', { name: 'Everything that fits' }))).toEqual(['Other Magazine', 'P4-AR Magazine'])
  })

  it('says so when nothing fits the slot', () => {
    setup({ slotKey: 'pen_1', weapon: null, utility: [] })
    expect(screen.getByRole('heading', { name: 'Nothing fits Pen 1' })).toBeInTheDocument()
  })

  it('keeps the search text when the slot changes', () => {
    const props = {
      weapon: RIFLE, weapons: [RIFLE, SMG], armours: [CORE], attachments: [], builds: [], armourBuilds: [],
      utility: [], knives: [], magazines: [], ownership: {}, onChoose: vi.fn(),
    }
    const { rerender } = render(<DndContext><ItemSource slotKey="primary" {...props} /></DndContext>)
    fireEvent.change(screen.getByLabelText('Filter by name or maker'), { target: { value: 'core' } })
    rerender(<DndContext><ItemSource slotKey="core" {...props} /></DndContext>)
    expect(screen.getByLabelText('Filter by name or maker')).toHaveValue('core')
    expect(rowNames(screen.getByRole('list', { name: 'Everything that fits' }))).toEqual(['Marauder Core'])
  })
})
