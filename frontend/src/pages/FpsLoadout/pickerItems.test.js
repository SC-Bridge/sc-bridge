import { describe, it, expect } from 'vitest'
import { entriesForSlot, attachmentEntries, nounForSlot, slotKind, defaultSort, filterEntries, sortEntries, buildQuality } from './pickerItems'

const RIFLE = { uuid: 'w1', name: 'Behr Rifle', sub_type: 'rifle', manufacturer_name: 'Behring', render_item_key: 'behr_rifle_01',
  base_stats: { item_name: 'P4-AR Rifle', dps: 220.4, damage: 22, rounds_per_minute: 600, effective_range: 80, damage_type: 'Ballistic' } }
const SMG = { uuid: 'w2', name: 'C54', sub_type: 'smg', manufacturer_name: 'Gemini',
  base_stats: { item_name: 'C54 SMG', dps: 175, damage: 15, rounds_per_minute: 700, damage_type: 'Ballistic' } }
const CORE = { uuid: 'a1', name: 'core', base_stats: { item_name: 'Marauder Core', armour_slot: 'core', armour_weight: 'Heavy', resist_physical: 0.6, resist_energy: 0.7, resist_distortion: 0.8, resist_thermal: 0.9 } }
const ARMS = { uuid: 'a2', name: 'arms', base_stats: { item_name: 'ADP Arms', armour_slot: 'arms', armour_weight: 'Medium', resist_physical: 0.7 } }
const UTIL = [
  { uuid: 'u1', name: 'MK-4 Frag Grenade', util_slot: 'throwable', manufacturer_name: 'Behring' },
  { uuid: 'u2', name: 'MedPen', util_slot: 'medical' },
  { uuid: 'u3', name: 'Pyro Multi-Tool', util_slot: 'gadget' },
  { uuid: 'u4', name: 'Tractor Attachment', util_slot: null },
]
const KNIVES = [{ uuid: 'k1', name: 'Combat Knife', util_slot: 'knife' }]
const MAGS = [
  { uuid: 'm1', name: 'P4-AR Magazine (30 cap)', magazine_capacity: 30, fits_class: 'behr_rifle_01' },
  { uuid: 'm2', name: 'Odd Magazine', magazine_capacity: null, fits_class: 'nothing_known' },
]
const CATALOGUE = {
  weapons: [RIFLE, SMG], armours: [CORE, ARMS],
  builds: [{ id: 5, kind: 'weapon', name: 'Long range', item_uuid: 'w1', weaponName: 'P4-AR Rifle', config: { qualities: { 0: 900, 1: 700 } } }],
  armourBuilds: [{ id: 7, kind: 'armour', name: 'Tough core', item_uuid: 'a1', itemName: 'Marauder Core', armourSlot: 'core', config: {} }],
  utility: UTIL, knives: KNIVES, magazines: MAGS,
}

describe('nounForSlot and slotKind', () => {
  it('names what each slot takes', () => {
    expect(nounForSlot('primary')).toBe('a weapon')
    expect(nounForSlot('legs')).toBe('leg armour')
    expect(nounForSlot('grenade_2')).toBe('a grenade')
    expect(nounForSlot('mag_5')).toBe('a magazine')
    expect(nounForSlot('util_knife')).toBe('a knife or tool')
    expect(slotKind('sidearm')).toBe('weapon')
    expect(slotKind('helmet')).toBe('armour')
    expect(slotKind('mag_1')).toBe('magazine')
    expect(slotKind('pen_1')).toBe('utility')
  })
})

describe('entriesForSlot', () => {
  it('lists every weapon and the weapon designs for a weapon slot, with key numbers', () => {
    const { kind, designs, items } = entriesForSlot('primary', CATALOGUE)
    expect(kind).toBe('weapon')
    expect(items.map((e) => e.name)).toEqual(['P4-AR Rifle', 'C54 SMG'])
    expect(designs.map((e) => e.name)).toEqual(['Long range'])
    expect(designs[0].facts).toEqual(['Your design of the P4-AR Rifle', 'Quality 800'])
    expect(items[0].numbers.map((n) => [n.label, n.text])).toEqual([
      ['DPS', '220.4'], ['Alpha', '22'], ['Fire rate', '600 RPM'], ['Range', '80 m'],
    ])
    expect(items.map((e) => e.facts)).toEqual([['Rifle', 'Ballistic'], ['SMG', 'Ballistic']])
    expect(entriesForSlot('primary', { weapons: [{ ...SMG, sub_type: 'unknown' }] }).items[0].facts).toEqual(['Ballistic'])
    // C54 has no range: the number is left out, not shown as NaN
    expect(items[1].numbers.map((n) => n.label)).not.toContain('Range')
  })

  it('lists only the armour for the chosen piece, showing how much damage it stops', () => {
    const { designs, items } = entriesForSlot('core', CATALOGUE)
    expect(items.map((e) => e.name)).toEqual(['Marauder Core'])
    expect(designs.map((e) => e.name)).toEqual(['Tough core'])
    expect(items[0].facts).toEqual(['Heavy armour'])
    expect(items[0].numbers.map((n) => [n.label, n.text])).toEqual([
      ['Physical', '40%'], ['Energy', '30%'], ['Distortion', '20%'], ['Thermal', '10%'],
    ])
    expect(entriesForSlot('arms', CATALOGUE).designs).toEqual([])
  })

  it('lists grenades for a grenade slot and pens for a pen slot', () => {
    expect(entriesForSlot('grenade_1', CATALOGUE).items.map((e) => e.name)).toEqual(['MK-4 Frag Grenade'])
    expect(entriesForSlot('pen_3', CATALOGUE).items.map((e) => e.name)).toEqual(['MedPen'])
  })

  it('lists knives and gadgets for the knife slot, and leaves out tool attachments', () => {
    const names = entriesForSlot('util_knife', CATALOGUE).items.map((e) => e.name)
    expect(names).toEqual(['Pyro Multi-Tool', 'Combat Knife'])
    expect(entriesForSlot('util_gadget', CATALOGUE).items.map((e) => e.name)).toEqual(['Pyro Multi-Tool'])
  })

  it('names the weapon a magazine fits when it is known', () => {
    const { items } = entriesForSlot('mag_2', CATALOGUE)
    expect(items[0].facts).toEqual(['Fits the P4-AR Rifle'])
    expect(items[0].numbers).toEqual([{ key: 'rounds', label: 'Rounds', value: 30, text: '30' }])
    expect(items[1].facts).toEqual([])
    expect(items[1].numbers).toEqual([])
  })
})

describe('attachmentEntries', () => {
  const OPTIC = { uuid: 'o1', name: 'Scope', slot: 'optic', attach_port_type: 'IronSight', attach_size: 1, zoom_scale: 4, damage_multiplier: 1 }
  const BARREL = { uuid: 'b1', name: 'Comp', slot: 'barrel', attach_port_type: 'Barrel', attach_size: 3, damage_multiplier: 1.05, recoil_strength: 0.9 }
  const WEAPON = { uuid: 'w', base_stats: { attachment_ports: [{ port_type: 'IronSight', size_min: 1, size_max: 1 }] } }

  it('lists only what the weapon on the bench can take', () => {
    expect(attachmentEntries(WEAPON, [OPTIC, BARREL]).map((e) => e.name)).toEqual(['Scope'])
    expect(attachmentEntries(null, [OPTIC])).toEqual([])
  })

  it('shows zoom and the changes an attachment makes, and leaves out what it does not change', () => {
    const [scope, comp] = attachmentEntries({ uuid: 'x' }, [OPTIC, BARREL])
    expect(scope.numbers.map((n) => [n.label, n.text])).toEqual([['Zoom', '4x']])
    expect(comp.numbers.map((n) => [n.label, n.text])).toEqual([['Damage', '+5%'], ['Recoil', '-10%']])
    expect(comp.facts).toEqual(['Barrel'])
  })
})

describe('sorting and filtering', () => {
  const { items } = entriesForSlot('primary', CATALOGUE)

  it('sorts weapons by DPS first, highest first', () => {
    const [key, dir] = defaultSort('weapon').split(':')
    expect(sortEntries(items, key, dir).map((e) => e.name)).toEqual(['P4-AR Rifle', 'C54 SMG'])
    expect(sortEntries(items, 'dps', 'asc').map((e) => e.name)).toEqual(['C54 SMG', 'P4-AR Rifle'])
    expect(sortEntries(items, 'range', 'asc').map((e) => e.name)).toEqual(['P4-AR Rifle', 'C54 SMG'])
    expect(defaultSort('utility')).toBe('name:asc')
  })

  it('filters by name, maker and damage type', () => {
    expect(filterEntries(items, { text: 'gemini' }).map((e) => e.name)).toEqual(['C54 SMG'])
    expect(filterEntries(items, { maker: 'Behring' }).map((e) => e.name)).toEqual(['P4-AR Rifle'])
    expect(filterEntries(items, { damageType: 'Laser' })).toEqual([])
  })

  it('can keep only magazines for given weapons', () => {
    const mags = entriesForSlot('mag_1', CATALOGUE).items
    expect(filterEntries(mags, { fitsClasses: new Set(['behr_rifle_01']) }).map((e) => e.name)).toEqual(['P4-AR Magazine (30 cap)'])
  })

  it('averages a design\'s qualities, 500 when none are set', () => {
    expect(buildQuality({ qualities: { a: 600, b: 800 } })).toBe(700)
    expect(buildQuality(null)).toBe(500)
  })
})
