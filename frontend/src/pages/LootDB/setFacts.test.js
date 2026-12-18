import { describe, it, expect } from 'vitest'
import { pieceKind, orderPieces, setNumbers, pieceRows, setPlaceRows, setNpcRows, setShopRows, setMissionRows } from './setFacts'

const resist = (v, stun = v) => ({
  resist_physical: v, resist_energy: v, resist_distortion: v, resist_thermal: v, resist_biochemical: v, resist_stun: stun,
})

const piece = (name, extra = {}) => ({
  uuid: name.toLowerCase().replace(/\s+/g, '-'),
  name,
  category: 'armour',
  sub_type: 'Heavy',
  rarity: 'Common',
  item_details: resist(0.6, 0.4),
  locations: { containers: [], shops: [], npcs: [], contracts: [] },
  ...extra,
})

describe('pieceKind', () => {
  it('reads the piece from the name', () => {
    expect(pieceKind(piece('Antium Arms'))).toBe('Arms')
    expect(pieceKind(piece('Overlord Helmet Predator'))).toBe('Helmet')
  })

  it('falls back to Helmet for helmets and Piece otherwise', () => {
    expect(pieceKind(piece('Strata', { category: 'helmet' }))).toBe('Helmet')
    expect(pieceKind(piece('Strata'))).toBe('Piece')
  })
})

describe('orderPieces', () => {
  it('runs head to toe, then the rest by name', () => {
    const names = orderPieces([
      piece('Antium Legs'), piece('Antium Backpack'), piece('Antium Arms'),
      piece('Antium Core'), piece('Antium Helmet'), piece('Antium Undersuit'),
    ]).map((p) => p.name)
    expect(names).toEqual([
      'Antium Helmet', 'Antium Core', 'Antium Arms', 'Antium Legs', 'Antium Backpack', 'Antium Undersuit',
    ])
  })
})

describe('setNumbers', () => {
  it('shows one figure when every piece gives the same resistance', () => {
    const numbers = setNumbers([piece('Antium Arms'), piece('Antium Core')])
    expect(numbers).toEqual([
      { label: 'Physical', value: '40%' }, { label: 'Energy', value: '40%' },
      { label: 'Distortion', value: '40%' }, { label: 'Thermal', value: '40%' },
      { label: 'Biochemical', value: '40%' }, { label: 'Stun', value: '60%' },
    ])
  })

  it('shows the range when pieces differ', () => {
    const numbers = setNumbers([piece('Antium Arms'), piece('Antium Undersuit', { item_details: resist(0.9) })])
    expect(numbers[0]).toEqual({ label: 'Physical', value: '10–40%' })
  })

  it('leaves out a resistance no piece has, and pieces without details', () => {
    const numbers = setNumbers([
      piece('Antium Arms', { item_details: { resist_physical: 0.6 } }),
      piece('Antium Backpack', { item_details: null }),
    ])
    expect(numbers).toEqual([{ label: 'Physical', value: '40%' }])
  })
})

describe('pieceRows', () => {
  it('links each piece to its detail page with what it is', () => {
    expect(pieceRows([piece('Antium Arms')])).toEqual([
      { key: 'antium-arms', label: 'Antium Arms', to: '/loot/antium-arms/detail', detail: 'Arms, Heavy, Common' },
    ])
  })

  it('leaves out a rarity of N/A and a missing type', () => {
    expect(pieceRows([piece('Antium Arms', { sub_type: null, rarity: 'N/A' })])[0].detail).toBe('Arms')
  })
})

describe('setPlaceRows', () => {
  const box = (key, p) => ({ location_key: key, per_container: p, container_type: 'Crate' })

  it('puts places that drop more of the set first and names the pieces', () => {
    const rows = setPlaceRows([
      piece('Antium Arms', { locations: { containers: [box('Stanton1_Shubin', 0.5), box('Pyro_Ruin', 0.01)] } }),
      piece('Antium Core', { locations: { containers: [box('Pyro_Ruin', 0.02)] } }),
    ])
    expect(rows.map((r) => r.key)).toEqual(['Pyro_Ruin', 'Stanton1_Shubin'])
    expect(rows[0]).toMatchObject({ to: '/poi/Pyro_Ruin', value: '2%', detail: 'All 2 pieces' })
    expect(rows[1].detail).toBe('Arms')
  })

  it('lists some of the pieces in words, head to toe', () => {
    const rows = setPlaceRows([
      piece('Antium Arms', { locations: { containers: [box('X', 0.1)] } }),
      piece('Antium Core', { locations: { containers: [box('X', 0.1)] } }),
      piece('Antium Legs', { locations: { containers: [] } }),
    ])
    expect(rows[0].detail).toBe('Core and Arms')
  })
})

describe('setNpcRows', () => {
  it('merges NPCs that carry several pieces', () => {
    const npc = { actor: 'Criminal_Guard_Heavy_01', faction: 'criminal_gang', faction_code: 'criminal_gang' }
    const rows = setNpcRows([
      piece('Antium Arms', { locations: { npcs: [npc] } }),
      piece('Antium Core', { locations: { npcs: [npc] } }),
    ])
    expect(rows).toHaveLength(1)
    expect(rows[0].detail).toBe('Criminal gang, carries all 2 pieces')
  })

  it('names the pieces an NPC carries when it is only some of them', () => {
    const npc = { actor: 'Criminal_Guard_Heavy_01', faction: 'criminal_gang' }
    const rows = setNpcRows([
      piece('Antium Arms', { locations: { npcs: [npc] } }),
      piece('Antium Core', { locations: { npcs: [npc] } }),
      piece('Antium Helmet', { locations: { npcs: [] } }),
    ])
    expect(rows[0].detail).toBe('Criminal gang, carries the core and arms')
  })

  it('says what an NPC carries when its faction is unknown', () => {
    const rows = setNpcRows([piece('Antium Helmet', { locations: { npcs: [{ actor: '09_super_04', faction: 'unknown' }] } }), piece('Antium Arms')])
    expect(rows[0].detail).toBe('Carries the helmet')
  })
})

describe('setShopRows', () => {
  it('sends each sold piece to its own page, where the shops and prices are', () => {
    const rows = setShopRows([
      piece('Antium Arms'),
      piece('Antium Helmet', { locations: { shops: [{ location_key: 'a' }, { location_key: 'b' }, { location_key: 'a' }] } }),
    ])
    expect(rows).toEqual([
      { key: 'antium-helmet', label: 'Antium Helmet', to: '/loot/antium-helmet/detail', detail: 'Sold in 2 shops' },
    ])
  })

  it('says shop, not shops, for one', () => {
    const rows = setShopRows([piece('Antium Helmet', { locations: { shops: [{ location_key: 'a' }] } })])
    expect(rows[0].detail).toBe('Sold in 1 shop')
  })
})

describe('setMissionRows', () => {
  it('lists the contracts that award the set, then other mission givers', () => {
    const rows = setMissionRows(
      [{ id: 7, title: 'Clear the outpost' }],
      [piece('Antium Arms', { locations: { contracts: [{ guild: 'Bounty Hunters Guild' }] } })],
    )
    expect(rows).toEqual([
      { key: 'contract:7', label: 'Clear the outpost', to: '/missions?view=all&highlight=7' },
      { key: 'Bounty Hunters Guild', label: 'Bounty Hunters Guild', to: '/missions?view=all&guild=Bounty%20Hunters%20Guild' },
    ])
  })

  it('skips a contract without a title', () => {
    expect(setMissionRows([{ id: 1, title: '' }], [])).toEqual([])
  })
})
