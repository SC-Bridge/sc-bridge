import {
  detailNumbers, statGroups, effectRows, placeRows, npcRows, shopRows, missionRows, blueprintRows, describe as describeText,
} from './detailFacts'

const armour = { category: 'armour', type: 'Char_Armor_Arms' }
const resists = {
  resist_physical: 0.3, resist_energy: 0.5, resist_distortion: 0.9,
  resist_thermal: 0.75, resist_biochemical: 0.8, resist_stun: 1,
}

describe('detailNumbers', () => {
  it('shows armour as its six resistances, each the share of damage stopped', () => {
    expect(detailNumbers(armour, resists)).toEqual([
      { label: 'Physical', value: '70%' },
      { label: 'Energy', value: '50%' },
      { label: 'Distortion', value: '10%' },
      { label: 'Thermal', value: '25%' },
      { label: 'Biochemical', value: '20%' },
      { label: 'Stun', value: '0%' },
    ])
  })

  it('treats a helmet as armour', () => {
    expect(detailNumbers({ category: 'helmet' }, resists)).toHaveLength(6)
  })

  it('leaves out a resistance the data lacks', () => {
    expect(detailNumbers(armour, { resist_physical: 0.4 })).toEqual([{ label: 'Physical', value: '60%' }])
  })

  it('leads a weapon with its damage figures', () => {
    expect(detailNumbers({ category: 'weapon' }, { dps: 312.456, damage: 18, rounds_per_minute: 1200, effective_range: 80 })).toEqual([
      { label: 'DPS', value: '312.5' },
      { label: 'Damage', value: '18' },
      { label: 'Fire rate', value: '1,200', unit: 'rpm' },
      { label: 'Range', value: '80', unit: 'm' },
    ])
  })

  it('gives a ship component its size, grade and the stat its type is for', () => {
    expect(detailNumbers({ category: 'ship_component', type: 'Shield' }, { type: 'Shield', size: 2, grade: 'B', shield_hp: 4500 })).toEqual([
      { label: 'Size', value: '2' },
      { label: 'Grade', value: 'B' },
      { label: 'Shield HP', value: '4,500' },
    ])
  })

  it('never returns a figure that cannot be shown', () => {
    expect(detailNumbers({ category: 'weapon' }, { dps: NaN, damage: null })).toEqual([])
    expect(detailNumbers({ category: 'prop' }, {})).toEqual([])
  })
})

describe('statGroups', () => {
  it('groups the remaining stats under headings, in sentence case', () => {
    const groups = statGroups({ category: 'weapon' }, {
      dps: 300, damage: 18, damage_type: 'Physical', fire_modes: ['Burst', 'Single'], burst_count: 3,
      projectile_speed: 900, ammo_capacity: 30, zoom_factor: 4, item_port_count: 3,
    })
    expect(groups).toEqual([
      {
        title: 'Combat',
        items: [
          { label: 'Damage type', value: 'Physical' },
          { label: 'Fire modes', value: '3-round burst, Single' },
          { label: 'Projectile speed', value: '900' },
          { label: 'Ammo capacity', value: '30' },
        ],
      },
      { title: 'Optics', items: [{ label: 'Zoom', value: '4x' }] },
      { title: 'Other', items: [{ label: 'Attachment slots', value: '3' }] },
    ])
  })

  it('does not repeat armour resistances shown as key numbers', () => {
    const groups = statGroups(armour, { ...resists, ir_emission: 1.2 })
    expect(groups).toEqual([{ title: 'Signature', items: [{ label: 'IR emission', value: '1.2' }] }])
  })

  it('shows a shield’s resistances as percentages', () => {
    const groups = statGroups({ category: 'ship_component', type: 'Shield' }, { type: 'Shield', shield_hp: 4500, resist_physical: 0.2 })
    expect(groups[0]).toEqual({ title: 'Defence', items: [{ label: 'Physical resistance', value: '80%' }] })
  })

  it('formats yes and no, multipliers and storage in the game’s words', () => {
    const groups = statGroups({ category: 'melee' }, { can_block: 1, can_takedown: 0 })
    expect(groups[0].items).toEqual([{ label: 'Can block', value: 'Yes' }, { label: 'Can take down', value: 'No' }])
    expect(statGroups({ category: 'attachment' }, { damage_multiplier: 1.1 })[0].items).toEqual([{ label: 'Damage', value: '110% of base' }])
    expect(statGroups({ category: 'clothing' }, { storage_capacity: 180000 })).toEqual([])
    expect(statGroups({ category: 'armour' }, { storage_capacity: 180000 })[0].items).toEqual([{ label: 'Storage', value: '180K µSCU' }])
  })

  it('leaves out metadata, the magazine and anything without a value', () => {
    expect(statGroups({ category: 'weapon' }, { name: 'X', description: 'Y', size: 3, magazine_name: 'Mag', power_draw: 4, damage_type: null })).toEqual([])
  })
})

describe('effectRows', () => {
  it('names each effect with its strength and duration', () => {
    expect(effectRows([
      { effect_key: 'Health', magnitude: 40, duration_seconds: 10 },
      { effect_key: 'StunRecoveryMask', magnitude: null, duration_seconds: null },
      { effect_key: 'SomeNewThing', magnitude: 2, duration_seconds: null },
    ])).toEqual([
      { label: 'Health', value: '40 for 10 s' },
      { label: 'Stun recovery', value: 'Active' },
      { label: 'Some new thing', value: '2' },
    ])
  })
})

describe('placeRows', () => {
  it('gives each place one row, best chance first, linked to the place', () => {
    const rows = placeRows([
      { location_key: 'ASDDelving', container_type: 'Weapons Large', per_container: 0.01 },
      { location_key: 'ASDDelving', container_type: 'Weapons Small', per_container: 0.05 },
      { location_key: 'Kareah', container_type: 'Weapons Large', per_container: 0.2 },
    ])
    expect(rows.map((r) => [r.to, r.value, r.detail])).toEqual([
      ['/poi/Kareah', '20%', 'Weapons Large'],
      ['/poi/ASDDelving', '5%', '2 kinds of container'],
    ])
    expect(rows[0].label).toBeTruthy()
  })

  it('shows a tiny chance without rounding it to nothing', () => {
    expect(placeRows([{ location_key: 'A', per_container: 0.000235 }])[0].value).toBe('0.02%')
  })
})

describe('npcRows', () => {
  it('lists each loadout once, linked to it, with its faction', () => {
    const rows = npcRows([
      { faction: 'Civilian', faction_code: 'civilian', actor: 'SLoadoutAssortment.Frontier_Guard_01' },
      { faction: 'Civilian', faction_code: 'civilian', actor: 'SLoadoutAssortment.Frontier_Guard_01' },
      { faction: 'Pyro Combat', faction_code: 'pyro_combat', actor: null },
    ])
    expect(rows).toHaveLength(2)
    expect(rows[0].to).toBe('/npc-loadouts?faction=civilian&loadout=SLoadoutAssortment.Frontier_Guard_01')
    expect(rows[0].detail).toBe('Civilian')
    expect(rows[1].to).toBe('/npc-loadouts?faction=pyro_combat')
  })

  it('leaves out a faction the data calls unknown, and a row with nothing to name', () => {
    const rows = npcRows([
      { faction: 'unknown', actor: 'Criminal_Gang_Guard_Heavy_06', location_key: 'f3cd8103-9ef1-53b8-bd81-58afe80eca82' },
      { faction: 'unknown', actor: null, location_key: 'f3cd8103-9ef1-53b8-bd81-58afe80eca82' },
      { faction: null, actor: null },
    ])
    expect(rows).toHaveLength(1)
    expect(rows[0].label).toBe('Criminal Gang Guard Heavy #06')
    expect(rows[0].detail).toBeNull()
    expect(rows[0].to).toBeUndefined()
  })

  it('reads a raw faction code as the faction, in sentence case, and links it', () => {
    const rows = npcRows([{ faction: 'criminal_gang', actor: 'SLoadoutAssortment.Criminal_Guard_Stanton_Heavy_01' }])
    expect(rows[0].detail).toBe('Criminal gang')
    expect(rows[0].to).toBe('/npc-loadouts?faction=criminal_gang&loadout=SLoadoutAssortment.Criminal_Guard_Stanton_Heavy_01')
  })
})

describe('shopRows', () => {
  const now = 1_800_000_000
  it('lists shops by place, each linked, with its price and where the price came from', () => {
    const rows = shopRows([
      { shop_name: 'Cubby Blast', shop_slug: 'cubby-blast-area18', location_label: 'Area 18', buy_price: 1326.4, price_source: 'uex', uex_date_modified: now - 3 * 86400 },
      { shop_name: 'Dumpers Depot', shop_slug: 'dumpers-depot-levski', location_label: 'Levski', buy_price: null, sell_price: 900, price_source: 'base' },
      { shop_name: 'Unknown Kiosk', location_label: 'Lorville', buy_price: 10, price_source: 'user' },
    ], now)
    expect(rows.map((r) => [r.label, r.to, r.value, r.detail])).toEqual([
      ['Cubby Blast', '/poi/shop/cubby-blast-area18', '1,326 aUEC', 'Area 18, price from UEX 3 days ago'],
      ['Dumpers Depot', '/poi/shop/dumpers-depot-levski', 'Sells for 900 aUEC', 'Levski'],
      ['Unknown Kiosk', undefined, '10 aUEC', 'Lorville, price reported by players'],
    ])
  })
})

describe('missionRows', () => {
  it('links each mission giver to its missions', () => {
    expect(missionRows([{ guild: 'Hurston Dynamics', contract_name: 'Hurston Dynamics' }])).toEqual([
      { key: 'Hurston Dynamics', label: 'Hurston Dynamics', to: '/missions?view=all&guild=Hurston%20Dynamics' },
    ])
  })
})

describe('blueprintRows', () => {
  it('links each blueprint with its craft time', () => {
    expect(blueprintRows([{ id: 7, craft_time_seconds: 150 }], 'Arrowhead')).toEqual([
      { key: '7', label: 'Arrowhead blueprint', to: '/crafting/7', value: '2 min 30 s' },
    ])
    expect(blueprintRows(undefined, 'X')).toEqual([])
  })
})

describe('describe', () => {
  it('repairs stored text and real line breaks', () => {
    expect(describeText('Range 10\\nTemp -20Â°C')).toBe('Range 10\nTemp -20°C')
    expect(describeText(null)).toBe(null)
  })
})
