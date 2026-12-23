// What the mining detail pages show (UX overhaul plan 36). Pure rules.
import { describe, it, expect } from 'vitest'
import { findElement, elementPage, findLocation, locationPage, qualityFor, findEquipment, equipmentPage } from './miningPages'

const dist = (name, mean = 300) => ({ id: name, name, min_quality: 1, max_quality: 1000, mean, stddev: 200 })
const DATA = {
  elements: [
    { id: 10, name: 'Iron Ore', class_name: 'iron_ore', category: 'Ore', instability: 350, resistance: 0.5, optimal_window_midpoint: 0.5, optimal_window_randomness: 0.15, optimal_window_thinness: 2, explosion_multiplier: 4, cluster_factor: 0.2 },
    { id: 12, name: 'Minableelement Fps Hadanite', class_name: 'minableelement_fps_hadanite', category: 'Other', instability: null, resistance: -0.4 },
  ],
  compositions: [
    { id: 1, uuid: 'c-iron', name: 'Iron (Ore)', class_name: 'CommonShipMineables_Iron', rock_type: 'surface_ship', composition_json: JSON.stringify([{ element: 'iron_ore', min_pct: 20, max_pct: 60, probability: 1 }, { element: 'tin_ore', min_pct: 1, max_pct: 5, probability: 0.5 }]) },
    { id: 2, uuid: 'c-iron-b', name: 'Asteroid (C-Type)', class_name: 'Asteroid_CType_Iron', rock_type: 'asteroid_ctype', composition_json: JSON.stringify([{ element: 'iron_ore', min_pct: 30, max_pct: 70, probability: 0.85 }]) },
    { id: 3, uuid: 'c-had', name: 'Hadanite', class_name: 'FPS_Composition_HadaniteDeposit', rock_type: 'fps', composition_json: JSON.stringify([{ element: 'minableelement_fps_hadanite', min_pct: 50, max_pct: 100, probability: 1 }]) },
  ],
  locations: [
    {
      id: 2, name: 'Daymar', system: 'Stanton', location_type: 'planet',
      deposits: JSON.stringify([
        { group_name: 'Harvestables', composition_guid: 'plant_revenant', relative_probability: 20, clustering_preset_guid: 'harvestables_cluster_large', rock_composition_uuid: null },
        { group_name: 'SpaceShip_Mineables', composition_guid: 'mining_common_iron', relative_probability: 30, clustering_preset_guid: 'commonshipmineable_cluster', rock_composition_uuid: 'c-iron' },
        { group_name: 'SpaceShip_Mineables', composition_guid: 'mining_common_iron', relative_probability: 10, clustering_preset_guid: 'commonshipmineable_cluster', rock_composition_uuid: 'c-iron' },
        { group_name: 'SpaceShip_Mineables', composition_guid: 'mining_uncommon_torite', relative_probability: 60, clustering_preset_guid: 'uncommonshipmineable_cluster', rock_composition_uuid: null },
        { group_name: 'FPS_Mineables', composition_guid: 'fpsmining_hadanite', relative_probability: 5, clustering_preset_guid: '', rock_composition_uuid: 'c-had' },
        { group_name: 'Salvage_BrokenShips_Poor', composition_guid: 'salvage_hull', relative_probability: 1, clustering_preset_guid: 'salvagescrap', rock_composition_uuid: null },
      ]),
    },
    { id: 1, name: 'HPP_Pyro_AkiroCluster', system: 'Pyro', location_type: 'belt', deposits: JSON.stringify([{ group_name: 'SpaceShip_Mineables', composition_guid: 'mining_asteroidcommon_iron', relative_probability: 1, clustering_preset_guid: '', rock_composition_uuid: 'c-iron-b' }]) },
    { id: 3, name: 'Empty Place', system: 'Nyx', location_type: 'surface', deposits: null },
  ],
  clustering_presets: [
    { name: 'CommonShipMineable_Cluster', probability_of_clustering: 100 },
    { name: 'UncommonShipMineable_Cluster', probability_of_clustering: 40 },
  ],
  quality_distributions: [
    dist('Creature_QualityDistribution_Default'),
    dist('CommonShipMineable_QualityDistribution_Default', 250),
    dist('CommonShipMineable_QualityOverride_Pyro', 400),
    dist('UncommonShipMineable_QualityDistribution_Default'),
    dist('UncommonShipMineable_QualityOverride_Torite', 600),
    dist('FPSMineable_QualityDistribution_Default'),
    dist('ShipMineable_QualityDistribution_Pyro_TEMPLATE'),
  ],
  lasers: [{ id: 7, name: 'Arbor MH1', size: 1, grade: 1, manufacturer: 'Greycat', beam_dps: 1850.4, beam_full_range: 30, beam_zero_range: 90, module_slots: 1, throttle_lerp_speed: 6.5, throttle_minimum: 0.2, extract_dps: null, mod_resistance: 0.25, mod_instability: -0.1, mod_filter: 0, render: { hash: 'm1m1m1m1m1m1m1m1' } }],
  modules: [{ id: 3, name: 'Brandt Module', type: 'active', size: 1, charges: 5, lifetime: 15, damage_multiplier: 1, mod_shatter_damage: -0.3, render: null }],
  gadgets: [{ id: 5, name: 'OptiMax', size: null, manufacturer: 'THCN', mod_optimal_window_size: 0.4 }],
}

describe('element page', () => {
  it('finds an element by its id, or nothing', () => {
    expect(findElement(DATA, '10').name).toBe('Iron Ore')
    expect(findElement(DATA, '999')).toBeNull()
    expect(findElement(null, '10')).toBeNull()
  })

  it('names the element and its key numbers', () => {
    const page = elementPage(DATA, findElement(DATA, '10'))
    expect(page.name).toBe('Iron Ore')
    expect(page.maker).toBe('Ore, ship mining')
    expect(page.numbers).toEqual([
      { label: 'Instability', value: '350' },
      { label: 'Resistance', value: '+50%' },
      { label: 'Places', value: '2' },
    ])
    expect(page.facts).toEqual([
      { label: 'Shatter risk', value: 'Moderate' },
      { label: 'Optimal window midpoint', value: '0.5' },
      { label: 'Optimal window randomness', value: '0.15' },
      { label: 'Optimal window thinness', value: '2' },
      { label: 'Explosion multiplier', value: '×4' },
      { label: 'Cluster factor', value: '0.2' },
    ])
  })

  it('lists the places it is found, its best share first, each linked', () => {
    const page = elementPage(DATA, findElement(DATA, '10'))
    expect(page.places).toEqual([
      { key: '1', label: 'Akiro Cluster', to: '/mining/location/1', detail: 'Pyro, asteroid belt. In Asteroid (C-Type)', value: 'Up to 70%' },
      { key: '2', label: 'Daymar', to: '/mining/location/2', detail: 'Stanton, planet. In Iron (Ore)', value: 'Up to 60%' },
    ])
  })

  it('lists the rock types it is in, with its share and chance', () => {
    const page = elementPage(DATA, findElement(DATA, '10'))
    expect(page.rocks).toEqual([
      { key: '2-0', name: 'Asteroid (C-Type)', kind: 'C-Type Asteroid', share: '30–70%', chance: '85%' },
      { key: '1-0', name: 'Iron (Ore)', kind: 'Surface, ship mining', share: '20–60%', chance: '100%' },
    ])
  })

  it('leaves out what an element does not have', () => {
    const page = elementPage(DATA, findElement(DATA, '12'))
    expect(page.name).toBe('Hadanite')
    expect(page.maker).toBe('Other, hand mining')
    expect(page.numbers).toEqual([{ label: 'Resistance', value: '−40%' }, { label: 'Places', value: '1' }])
    expect(page.facts).toEqual([])
  })
})

describe('location page', () => {
  const page = locationPage(DATA, findLocation(DATA, '2'))

  it('names the place and counts what it holds', () => {
    expect(page.name).toBe('Daymar')
    expect(page.maker).toBe('Stanton, planet')
    expect(page.numbers).toEqual([{ label: 'Elements', value: '3' }, { label: 'Rock types', value: '3' }])
  })

  it('links each element found there, richest first', () => {
    expect(page.elements.map((e) => [e.label, e.to, e.value])).toEqual([
      ['Hadanite', '/mining/element/12', 'Up to 100%'],
      ['Iron Ore', '/mining/element/10', 'Up to 60%'],
      ['Tin Ore', null, 'Up to 5%'],
    ])
  })

  it('groups the rocks by how they are mined, with their chance among that kind here', () => {
    expect(page.groups.map((g) => g.title)).toEqual(['Ship mining', 'Hand mining'])
    expect(page.groups[0].rows).toEqual([
      { key: 'Torite|Uncommon', name: 'Torite', rarity: 'Uncommon', chance: '60%', cluster: '40%' },
      { key: 'Iron (Ore)|Common', name: 'Iron (Ore)', rarity: 'Common', chance: '40%', cluster: '100%' },
    ])
    expect(page.groups[1].rows).toEqual([{ key: 'Hadanite|', name: 'Hadanite', rarity: null, chance: '100%', cluster: null }])
  })

  it('shows the quality spread for each kind of rock there, matched by name', () => {
    expect(page.quality.map((q) => [q.title, q.source])).toEqual([
      ['Common ship rocks', 'CommonShipMineable_QualityDistribution_Default'],
      ['Uncommon ship rocks, Torite', 'UncommonShipMineable_QualityOverride_Torite'],
      ['Hand-mined deposits', 'FPSMineable_QualityDistribution_Default'],
    ])
    const common = page.quality[0]
    expect(common.detail).toBe('Quality from 1 to 1,000')
    expect(common.bands.map((b) => b.label)).toEqual(['0 to 200', '200 to 400', '400 to 600', '600 to 800', '800 to 1,000'])
    expect(common.bands.reduce((s, b) => s + b.share, 0)).toBeCloseTo(1)
  })

  it('a place with nothing to mine has no groups', () => {
    const empty = locationPage(DATA, findLocation(DATA, '3'))
    expect(empty.groups).toEqual([])
    expect(empty.elements).toEqual([])
    expect(empty.quality).toEqual([])
    expect(empty.maker).toBe('Nyx, surface')
  })
})

describe('qualityFor', () => {
  const D = DATA.quality_distributions
  it('uses the Pyro override in Pyro, else the default', () => {
    expect(qualityFor(D, { kind: 'ship', tier: 'Common', system: 'Pyro', guid: 'mining_asteroidcommon_iron' }).name).toBe('CommonShipMineable_QualityOverride_Pyro')
    expect(qualityFor(D, { kind: 'ship', tier: 'Common', system: 'Stanton', guid: 'mining_common_iron' }).name).toBe('CommonShipMineable_QualityDistribution_Default')
  })
  it('uses an override named for the rock, and never a creature or template spread', () => {
    expect(qualityFor(D, { kind: 'ship', tier: 'Uncommon', system: 'Stanton', guid: 'mining_uncommon_torite' }).name).toBe('UncommonShipMineable_QualityOverride_Torite')
    expect(qualityFor(D, { kind: 'ship', tier: null, system: 'Pyro', guid: 'mining_asteroidgoldonly' })).toBeNull()
    expect(qualityFor(D, { kind: 'vehicle', tier: null, system: 'Stanton', guid: 'groundvehiclemining_beradom' })).toBeNull()
  })
})

describe('equipment page', () => {
  it('finds equipment by kind and id, or nothing', () => {
    expect(findEquipment(DATA, 'laser', '7').name).toBe('Arbor MH1')
    expect(findEquipment(DATA, 'laser', '3')).toBeNull()
    expect(findEquipment(DATA, 'drill', '7')).toBeNull()
  })

  it('gives a laser its render, numbers and facts', () => {
    const page = equipmentPage('laser', findEquipment(DATA, 'laser', '7'))
    expect(page.src).toBe('https://renders.scbridge.app/m1m1m1m1m1m1m1m1/2048.webp')
    expect(page.maker).toBe('Greycat')
    expect(page.kind).toBe('Laser')
    expect(page.numbers).toEqual([
      { label: 'Mining power', value: '1,850.4' },
      { label: 'Module slots', value: '1' },
      { label: 'Size', value: '1' },
    ])
    expect(page.facts).toEqual([
      { label: 'Kind', value: 'Mining laser' },
      { label: 'Grade', value: '1' },
      { label: 'Full power out to', value: '30 m' },
      { label: 'No power past', value: '90 m' },
      { label: 'Throttle speed', value: '6.5' },
      { label: 'Lowest throttle', value: '20%' },
    ])
  })

  it('names each modifier, whether it helps, strongest first', () => {
    const page = equipmentPage('laser', findEquipment(DATA, 'laser', '7'))
    expect(page.modifiers).toEqual([
      { key: 'mod_resistance', label: 'Resistance', detail: 'Hurts: the rock resists more', value: '+25%' },
      { key: 'mod_instability', label: 'Instability', detail: 'Helps: the rock is steadier', value: '−10%' },
    ])
  })

  it('describes modules and gadgets', () => {
    const mod = equipmentPage('module', findEquipment(DATA, 'module', '3'))
    expect(mod.src).toBeNull()
    expect(mod.numbers).toEqual([{ label: 'Uses', value: '5' }, { label: 'Size', value: '1' }])
    expect(mod.facts).toEqual([{ label: 'Kind', value: 'Active module' }, { label: 'Lasts', value: '15 s' }])
    const gadget = equipmentPage('gadget', findEquipment(DATA, 'gadget', '5'))
    expect(gadget.numbers).toEqual([])
    expect(gadget.facts).toEqual([{ label: 'Kind', value: 'Gadget' }])
    expect(gadget.modifiers.map((m) => [m.label, m.value])).toEqual([['Optimal window', '+40%']])
  })
})
