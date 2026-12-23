// Pure rules for the mission and faction pages (UX overhaul plan 32).
import { describe, it, expect, vi } from 'vitest'
import {
  missionTypeTitle, typeDescription, tierRows, blueprintGroups, areaLocations,
  factionTitle, factionFacts, factionMissions, factionTypeOptions, oldMissionTarget,
  factionSlugFor, rankRows,
} from './missionPages'

describe('mission page', () => {
  it('titles a mission by its type, not its faction', () => {
    expect(missionTypeTitle({ mission_type: 'Investigation', display_name: 'Hockrow Agency' })).toBe('Investigation')
    expect(missionTypeTitle({ mission_type: null, display_name: 'Hockrow Agency' })).toBe('Mission')
  })

  it('puts the game’s run-together type names into words, in sentence case', () => {
    expect(['Tsg Fullstrikeonstation', 'Shiprefueling', 'Boardship', 'Battaglia Story1', 'Resource Gathering', 'Soo2', '']
      .map((t) => missionTypeTitle({ mission_type: t })))
      .toEqual(['Station assault', 'Ship refuelling', 'Board ship', 'Story mission', 'Resource gathering', 'Mission', 'Mission'])
  })

  it('describes the mission types it knows', () => {
    expect(typeDescription('Escort')).toMatch(/Escort a ship/)
    expect(typeDescription('Battaglia Story1')).toBeNull()
  })

  it('lists difficulties with the rank they need and the reputation they earn', () => {
    const rows = tierRows([
      { difficulty: 'VeryEasy', min_rank: 0, rep_reward: 100, rep_rewards: [{ faction_slug: 'headhunters', amount: 100 }] },
      { difficulty: 'Hard', min_rank: 3, rep_reward: 400 },
      { difficulty: 'Super', min_rank: 0, rep_reward: null, rep_rewards: [] },
    ])
    expect(rows).toEqual([
      { key: 'VeryEasy', label: 'Very easy', detail: 'Earns 100 reputation with Headhunters', value: 'Neutral' },
      { key: 'Hard', label: 'Hard', detail: 'Earns 400 reputation', value: 'Sr. Contractor' },
      { key: 'Super', label: 'Super', detail: null, value: 'Neutral' },
    ])
  })

  it('groups reward blueprints by kind, weapons first, each linking to its blueprint', () => {
    const groups = blueprintGroups([
      { id: 3, name: 'Ammo box', type: 'ammo' },
      { id: 1, name: 'Zenith', type: 'weapons' },
      { id: 2, name: 'Arden core', type: 'armour' },
      { id: 4, name: 'Odd', type: null },
    ])
    expect(groups.map((g) => [g.title, g.items.map((b) => b.id)])).toEqual([
      ['Weapons', [1]], ['Armour', [2]], ['Ammo', [3]], ['Other', [4]],
    ])
    expect(groups[0].items[0].to).toBe('/crafting/1')
  })

  it('leaves out blueprints the game names only by code, counting them per kind', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const groups = blueprintGroups([
      { id: 1, name: 'P4-AR Rifle', type: 'weapons' },
      { id: 2, name: 'behr_rifle_ballistic_02_mag_civilian', type: 'ammo' },
      { id: 3, name: 'gmni_smg_ballistic_01_mag', type: 'ammo' },
    ])
    expect(groups).toEqual([
      { kind: 'weapons', title: 'Weapons', items: [{ id: 1, name: 'P4-AR Rifle', type: 'weapons', to: '/crafting/1' }], unnamed: 0 },
      { kind: 'ammo', title: 'Ammo', items: [], unnamed: 2 },
    ])
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })

  it('names the places a mission type sends players, as location links', () => {
    expect(areaLocations('Elimination')).toEqual([
      { key: 'UGFs', label: 'Bunkers', to: '/poi/UGFs' },
      { key: 'ColonialOutpost', label: 'Colonial outposts', to: '/poi/ColonialOutpost' },
      { key: 'DCDelving', label: 'Distribution centres', to: '/poi/DCDelving' },
    ])
    expect(areaLocations('Hauling')).toEqual([])
  })
})

const FACTION = {
  faction: { slug: 'headhunters', display_name: 'Headhunters', guild: 'thecouncil_guild', focus: 'Piracy, Racketeering', leadership: 'Kima Farrell', headquarters: null, is_lawful: 0, allies_json: '["XenoThreat"]', enemies_json: 'not json' },
  systems: ['Pyro'],
  stats: { mission_count: 3, blueprint_count: 12 },
  generators: [
    { key: 'headhunters_shipambush', mission_type: 'Ambush', blueprint_pools: [{ blueprints: [{ id: 1 }, { id: 2 }] }] },
    { key: 'headhunters_patrol', mission_type: 'Patrol', blueprint_pools: [] },
  ],
  pu_missions: [
    { id: 100097, title: 'Reputation Management', description: 'Loud.', reward_amount: 12000, reward_currency: 'aUEC', category: 'mercenary' },
    { id: 100098, title: 'Empty stub', description: null, reward_amount: 0, category: 'mercenary' },
  ],
  contracts: [
    { id: 94601, title: 'Armor with horn and string', category: 'Small Items', reward_amount: 0, reward_text: 'Ana Core Endro' },
  ],
  prerequisites: {},
  rep_requirements: {},
  rep_ladder: null,
}

describe('faction page', () => {
  it('titles contract givers by their name, not their key', () => {
    expect(factionTitle({ slug: 'wikelo', display_name: 'wikelo' })).toBe('Wikelo')
    expect(factionTitle({ slug: 'gfs', display_name: 'gfs' })).toBe("Gilly's Flight School")
    expect(factionTitle({ slug: 'headhunters', display_name: 'Headhunters' })).toBe('Headhunters')
  })

  it('lists the faction facts it has, in words, and logs allies it cannot read', () => {
    const facts = factionFacts(FACTION.faction, FACTION.systems)
    expect(facts).toEqual([
      { label: 'Guild', value: 'The Council' },
      { label: 'Focus', value: 'Piracy, Racketeering' },
      { label: 'Led by', value: 'Kima Farrell' },
      { label: 'Headquarters', value: null },
      { label: 'Occupation', value: null },
      { label: 'Association', value: null },
      { label: 'Law', value: 'Unlawful' },
      { label: 'Systems', value: 'Pyro' },
      { label: 'Allies', value: 'XenoThreat' },
      { label: 'Rivals', value: null },
    ])
  })

  it('leaves out facts the game fills with N/A', () => {
    const facts = factionFacts({ leadership: 'N/A', association: 'n/a', occupation: 'InfoAgent' }, [])
    expect(facts.find((f) => f.label === 'Led by').value).toBeNull()
    expect(facts.find((f) => f.label === 'Association').value).toBeNull()
    expect(facts.find((f) => f.label === 'Occupation').value).toBe('InfoAgent')
  })

  it('lists mission types as links to their page, and missions and contracts as links to the list', () => {
    const { types, missions } = factionMissions(FACTION)
    expect(types).toEqual([
      { key: 'gen-headhunters_shipambush', label: 'Ambush', to: '/missions/headhunters_shipambush', detail: '2 blueprint rewards', category: 'Ambush' },
      { key: 'gen-headhunters_patrol', label: 'Patrol', to: '/missions/headhunters_patrol', detail: null, category: 'Patrol' },
    ])
    expect(missions).toEqual([
      { key: 'contract-94601', label: 'Armor with horn and string', to: '/missions?highlight=94601', detail: 'Collection. Rewards Ana Core Endro', value: null, category: 'Small Items' },
      { key: 'pu-100097', label: 'Reputation Management', to: '/missions?highlight=m-100097', detail: 'Mercenary', value: '12,000 aUEC', category: 'mercenary' },
    ])
  })

  it('folds a mission the game repeats per planet into one row, as the list does', () => {
    const repeat = (id) => ({ id, title: 'Ripe for Retribution', description: 'Kill.', reward_amount: 12000, reward_currency: 'aUEC', category: 'mercenary' })
    const { missions } = factionMissions({ pu_missions: [repeat(1), repeat(2), repeat(3)] })
    expect(missions).toEqual([
      { key: 'pu-1', label: 'Ripe for Retribution', to: '/missions?highlight=m-1', detail: 'Mercenary, offered at 3 places', value: '12,000 aUEC', category: 'mercenary' },
    ])
  })

  it('tells apart mission types with the same name by their key', () => {
    const data = { generators: [
      { key: 'headhunters_mercenary_fps', mission_type: 'Delivery', blueprint_pools: [] },
      { key: 'hh_courier', mission_type: 'Delivery', blueprint_pools: [] },
      { key: 'shubin_resourcegathering_shipmining', mission_type: 'Resource Gathering', blueprint_pools: [] },
      { key: 'shubin_resourcegathering_fpsmining', mission_type: 'Resource Gathering', blueprint_pools: [] },
      { key: 'adagio_generator', mission_type: 'Salvage', blueprint_pools: [] },
      { key: 'adagio_resourcegathering_shipsalvage', mission_type: 'Salvage', blueprint_pools: [] },
      { key: 'tutorial_generator_stanton2', mission_type: 'Tutorial', blueprint_pools: [] },
      { key: 'tutorial_generator_template', mission_type: 'Tutorial', blueprint_pools: [] },
      { key: 'shubininterstellar', mission_type: 'Power Facility', blueprint_pools: [] },
    ] }
    expect(factionMissions(data).types.map((t) => t.label)).toEqual([
      'Delivery, on foot', 'Delivery, courier', 'Resource gathering, ship mining', 'Resource gathering, mining on foot',
      'Salvage', 'Salvage, ship salvage', 'Tutorial, Stanton 2', 'Tutorial, template', 'Power facility',
    ])
  })

  it('filters by the old ?type values, the raw category', () => {
    const { types, missions } = factionMissions(FACTION, 'mercenary')
    expect(types).toEqual([])
    expect(missions.map((m) => m.key)).toEqual(['pu-100097'])
  })

  it('puts a reward in words on the second line, where it can wrap', () => {
    const reward = 'Ana Arms Endro, Ana Legs Endro, Ana Core Endro, Ana Helmet Endro'
    const { missions } = factionMissions({ contracts: [{ id: 7, title: 'Full set', category: 'Small Items', reward_amount: 0, reward_text: reward }] })
    expect(missions[0]).toMatchObject({ detail: `Collection. Rewards ${reward}`, value: null })
  })

  it('matches ?type whatever its case', () => {
    expect(factionMissions(FACTION, 'MERCENARY').missions.map((m) => m.key)).toEqual(['pu-100097'])
    expect(factionMissions(FACTION, 'patrol').types).toHaveLength(1)
  })

  it('offers each type there is, with counts', () => {
    expect(factionTypeOptions(FACTION)).toEqual([
      { value: '', label: 'Any type' },
      { value: 'Ambush', label: 'Ambush (1)' },
      { value: 'Small Items', label: 'Collection (1)' },
      { value: 'mercenary', label: 'Mercenary (1)' },
      { value: 'Patrol', label: 'Patrol (1)' },
    ])
  })

  it('sends an old ?mission= link where that mission now lives', () => {
    expect(oldMissionTarget('gen-headhunters_shipambush')).toBe('/missions/headhunters_shipambush')
    expect(oldMissionTarget('pu-100097')).toBe('/missions?highlight=m-100097')
    expect(oldMissionTarget('contract-94601')).toBe('/missions?highlight=94601')
    expect(oldMissionTarget('nonsense')).toBeNull()
    expect(oldMissionTarget('')).toBeNull()
  })

  it('lists the named reputation ranks with what each needs and gives', () => {
    expect(rankRows({ scope_name: 'Affinity', standings: [
      { name: 'Hated', min_reputation: -10000, is_gated: 0, perks: [] },
      { name: '8f67ffc7-d4ef-4499-b23f-594ea3484012', min_reputation: -9500, is_gated: 0, perks: [] },
      { name: 'Exalted', min_reputation: 10000, is_gated: 1, perks: [{ perk_name: 'x', display_name: 'Discounts' }] },
    ] })).toEqual([
      { label: 'Hated', value: '-10,000' },
      { label: 'Exalted', value: '10,000, a locked rank. Discounts' },
    ])
    expect(rankRows(null)).toEqual([])
  })
})

describe('faction of a mission', () => {
  const known = new Set(['covalexshipping', 'eckhartsecurity', 'ruto', 'redwindlinehaul', 'wikelo', 'twitchgang'])
  it('finds the faction page for the giver keys the game uses', () => {
    expect(factionSlugFor('ruto', known)).toBe('ruto')
    expect(factionSlugFor('missiongiver_redwindlinehaul', known)).toBe('redwindlinehaul')
    expect(factionSlugFor('missiongiver_covalexindependentcontractors', known)).toBe('covalexshipping')
    expect(factionSlugFor('mileseckhart', known)).toBe('eckhartsecurity')
    expect(factionSlugFor('teciapacheco', known)).toBe('twitchgang')
    expect(factionSlugFor('wikelo', known)).toBe('wikelo')
  })

  it('has none for a giver with no faction page', () => {
    expect(factionSlugFor('microtechbountydepartment', known)).toBeNull()
    expect(factionSlugFor(null, known)).toBeNull()
  })
})
