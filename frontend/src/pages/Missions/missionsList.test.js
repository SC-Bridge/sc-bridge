import { describe, it, expect, vi } from 'vitest'
import {
  missionKind, tidyMissionTitle, missionTitleText, missionEntries, foldVariants, filterMissions, pageOf,
  groupByGiver, filterOptions, linkedFilters, payText, rankNeeded, missionDetail, repFocus, sortChoice,
  factionTiles, factionReputations, careerReputations, missionNumbers, highlightedRow, DEFAULTS, PAGE_SIZE,
} from './missionsList'

const f = (over = {}) => ({ ...DEFAULTS, ...over })

const MISSION_DATA = {
  missions: [
    { id: 1, title: 'Get the goods', category: 'mercenary', giver_name: 'ruto', reward_amount: 110000, reward_currency: 'aUEC', is_lawful: 0, min_reputation: 3, location_ref: 'stanton1', time_limit_minutes: 60, max_players: 1, once_only: 1, rep_summary: 'S', rep_fail: null, rep_abandon: null, description: 'Bring it back.' },
    { id: 2, title: 'Get the goods', category: 'mercenary', giver_name: null, reward_amount: 110000, reward_currency: 'aUEC', is_lawful: 0, min_reputation: 3, location_ref: 'stanton2' },
    { id: 3, title: 'Cargo run', category: 'hauling_planetary', giver_name: 'missiongiver_redwindlinehaul', reward_amount: 12000, reward_currency: 'aUEC', is_lawful: 1, min_reputation: 0 },
    { id: 4, title: 'Wildlife Control: {Creature}', category: 'mercenary', giver_name: 'vaughn', reward_amount: 5000, reward_currency: 'aUEC', is_lawful: 1, is_template: 1 },
    { id: 5, title: 'Big bounty', category: 'bountyhunter', giver_name: 'vaughn', reward_amount: 0, is_dynamic_reward: 1, reward_currency: 'aUEC', is_lawful: 1, fail_if_criminal: 1 },
  ],
  prerequisites: { 1: [{ title: 'Meet Ruto' }] },
  rep_requirements: { 5: [{ comparison: 'GreaterThanOrEqualTo', standing_slug: 'outsider', faction_slug: 'vaughn' }] },
  rep_changes: { 1: [{ scope_slug: 'affinity', event: 'fail', size_code: 'XXS', direction: 'negative', rep_amount: -250 }] },
}
const CONTRACTS = [
  { id: 7, title: 'Deliver a Polaris', category: 'Vehicle Delivery', giver_slug: 'wikelo', reward_amount: 0, reward_text: 'Polaris', reward_vehicle_slug: 'polaris', requirements_json: '[{"quantity":3,"item":"Irradiated Pearl"}]', sequence_num: 2 },
]
const rows = () => foldVariants(missionEntries(CONTRACTS, MISSION_DATA))

describe('mission kinds', () => {
  it('names each kind in words, merging the ones that mean the same', () => {
    expect(['bountyhunter', 'hauling_planetary', 'missiontype.delivery', 'Vehicle Delivery', 'Small Items', 'ecn', 'mercenary', 'Combat Gauntlet']
      .map(missionKind)).toEqual(['Bounty hunter', 'Planetary hauling', 'Delivery', 'Delivery', 'Collection', 'ECN', 'Mercenary', 'Combat gauntlet'])
    expect(missionKind(null)).toBeNull()
  })
})

describe('mission titles', () => {
  it('tidies the placeholders it knows and gives up on the rest', () => {
    expect(tidyMissionTitle('{ReputationRank} Rank - Direct {CargoGradeToken} Cargo Haul')).toBe('Direct cargo haul')
    expect(tidyMissionTitle('Bounty Assignment: {TargetName} (HRT)')).toBe('Bounty assignment (HRT)')
    expect(tidyMissionTitle('{DataHeistTitle_VH}')).toBeNull()
    expect(tidyMissionTitle('Escort {ShipName} safely')).toBeNull()
  })

  it('shows a template’s unknown placeholders in brackets, never in braces', () => {
    expect(missionTitleText('Wildlife Control: {Creature}')).toBe('Wildlife Control: [creature]')
    expect(missionTitleText('{ReputationRank} Rank - {CargoGradeToken} Cargo Haul')).toBe('Cargo haul')
    expect(missionTitleText('get the goods')).toBe('Get the goods')
  })
})

describe('rows', () => {
  it('folds a mission the game repeats per planet into one row, keeping a giver', () => {
    const r = rows().find((x) => x.title === 'Get the goods')
    expect(r.variants).toBe(2)
    expect(r.giver).toBe('Ruto')
  })

  it('hides templates unless asked, and filters by faction, type, source and pay', () => {
    const all = rows()
    expect(filterMissions(all, f()).map((r) => r.title)).not.toContain('Wildlife Control: [creature]')
    expect(filterMissions(all, f({ templates: '1' })).map((r) => r.title)).toContain('Wildlife Control: [creature]')
    expect(filterMissions(all, f({ giver: 'Ruto' })).map((r) => r.title)).toEqual(['Get the goods'])
    expect(filterMissions(all, f({ cat: 'Planetary hauling' })).map((r) => r.title)).toEqual(['Cargo run'])
    expect(filterMissions(all, f({ source: 'contract' })).map((r) => r.title)).toEqual(['Deliver a Polaris'])
    expect(filterMissions(all, f({ pay: '50000' })).map((r) => r.title)).toEqual(['Get the goods'])
  })

  it('keeps old links working: a kind in other words, a guild, a reputation', () => {
    const all = rows()
    expect(filterMissions(all, f({ cat: 'Delivery' })).map((r) => r.title)).toEqual(['Deliver a Polaris'])
    expect(filterMissions(all, f({ cat: 'bountyhunter' })).map((r) => r.title)).toEqual(['Big bounty'])
    expect(filterMissions(all, f({ guild: 'wikelo' })).map((r) => r.title)).toEqual(['Deliver a Polaris'])
    expect(filterMissions(all, f({ rep: 'affinity' })).map((r) => r.title)).toEqual(['Get the goods'])
  })

  it('finds a mission by the game’s own title, as the location page links it', () => {
    const all = rows()
    expect(filterMissions(all, f({ q: 'Wildlife Control: {Creature}', templates: '1' })).map((r) => r.title)).toEqual(['Wildlife Control: [creature]'])
  })

  it('sorts by name, pay, faction or rank', () => {
    const all = rows()
    expect(filterMissions(all, f()).map((r) => r.title)).toEqual(['Big bounty', 'Cargo run', 'Deliver a Polaris', 'Get the goods'])
    expect(filterMissions(all, f({ sort: 'reward' })).map((r) => r.title)[0]).toBe('Get the goods')
    expect(filterMissions(all, f({ sort: 'reward', dir: 'asc' })).map((r) => r.title)[0]).toBe('Big bounty')
    expect(sortChoice(f({ sort: 'nonsense' }))).toEqual({ sort: 'name', dir: 'asc', value: 'name-asc' })
  })

  it('pages 50 at a time and opens a highlighted contract on its page', () => {
    const many = Array.from({ length: 120 }, (_, i) => ({ id: `c-${i}`, contract_id: i, title: `T${String(i).padStart(3, '0')}`, reward_amount: 0 }))
    expect(pageOf(many, f(), null)).toMatchObject({ page: 1, count: 3 })
    expect(pageOf(many, f(), '75').page).toBe(2)
    expect(pageOf(many, f({ page: '3' }), '75').page).toBe(3)
    expect(pageOf(many, f({ page: '99' }), null).rows).toHaveLength(120 - 2 * PAGE_SIZE)
  })

  it('finds a highlighted mission (?highlight=m-id), even one folded into another row', () => {
    const all = rows()
    expect(highlightedRow(all, 'm-3').title).toBe('Cargo run')
    expect(highlightedRow(all, 'm-2').id).toBe('m-1')
    expect(highlightedRow(all, '7').id).toBe('c-7')
    expect(highlightedRow(all, 'm-999')).toBeNull()
    expect(highlightedRow(all, null)).toBeNull()
    const many = Array.from({ length: 120 }, (_, i) => ({ id: `m-${i}`, ids: [`m-${i}`], mission_id: i, title: `T${i}`, reward_amount: 0 }))
    expect(pageOf(many, f(), 'm-75').page).toBe(2)
  })

  it('keeps the game’s giver key on each row, for its faction page', () => {
    const all = rows()
    expect(all.find((r) => r.id === 'm-3').giver_key).toBe('missiongiver_redwindlinehaul')
    expect(all.find((r) => r.id === 'c-7').giver_key).toBe('wikelo')
  })

  it('groups by faction, the biggest first and the rows with no giver last', () => {
    const groups = groupByGiver([{ giver: null }, { giver: 'B' }, { giver: 'A' }, { giver: 'A' }])
    expect(groups.map((g) => g.giver)).toEqual(['A', 'B', null])
  })
})

describe('filter options', () => {
  it('offers the factions, types and sources there are, with counts', () => {
    const o = filterOptions(rows(), f())
    expect(o.givers.map((x) => x.label)).toEqual(['Any faction', 'Red Wind Linehaul (1)', 'Ruto (1)', 'Vaughn (1)', 'Wikelo (1)'])
    expect(o.kinds.map((x) => x.value)).toContain('Planetary hauling')
    expect(o.sources.map((x) => x.value)).toEqual(['', 'dynamic', 'contract'])
  })

  it('shows the kind an old link sets in the Type select', () => {
    expect(filterOptions(rows(), f({ cat: 'bountyhunter' })).kindValue).toBe('Bounty hunter')
  })

  it('names the filters a link set that have no control', () => {
    expect(linkedFilters(f({ rep: 'affinity', guild: 'Wikelo' }))).toEqual(['that change Affinity reputation', 'from Wikelo'])
  })
})

describe('one row', () => {
  it('says what it pays', () => {
    expect(payText({ reward_amount: 5000, reward_max: 9000 })).toBe('5,000–9,000 aUEC')
    expect(payText({ reward_amount: 0, is_dynamic_reward: true })).toBe('Pay varies')
    expect(payText({ reward_amount: 0 })).toBeNull()
  })

  it('says what reputation it needs', () => {
    expect(rankNeeded({ min_reputation: 3 })).toBe('Rank 3')
    expect(rankNeeded({ min_reputation: 0 })).toBe('Open to all')
  })

  it('lays out a mission’s facts, warnings and chain, leaving out what it lacks', () => {
    const r = rows().find((x) => x.title === 'Get the goods')
    const d = missionDetail(r, MISSION_DATA)
    const facts = Object.fromEntries(d.facts.filter((x) => x.value).map((x) => [x.label, x.value]))
    expect(facts).toMatchObject({
      Type: 'Mercenary', System: 'Stanton', Pay: '110,000 aUEC', 'Time limit': '60 minutes', Players: 'Solo',
      'Can be repeated': 'No, once only', Legal: 'No, unlawful', 'Reputation needed': 'Rank 3',
      'Reputation if failed': 'Affinity −250', 'Offered at': '2 places',
    })
    expect(d.prerequisites).toEqual(['Meet Ruto'])
    expect(d.reputations).toEqual([{ key: 'affinity', label: 'Affinity', to: '/missions?rep=affinity' }])
    expect(JSON.stringify(d)).not.toMatch(/undefined|NaN/)
  })

  it('links a contract’s reward and lists what to deliver', () => {
    const d = missionDetail(rows().find((x) => x.source === 'contract'), MISSION_DATA)
    expect(d.reward).toEqual({ label: 'Polaris', to: '/ships/polaris' })
    expect(d.deliveries).toEqual(['3 × Irradiated Pearl'])
    expect(d.facts.find((x) => x.label === 'Legal').value).toBeNull()
  })

  it('drops a briefing line that is only a placeholder, and brackets one inside a sentence', () => {
    const d = missionDetail({ source: 'dynamic', mission_id: 9, description: 'Help me out.\n\n{Itinerary}\n\nMeet at {Location} soon.' })
    expect(d.briefing).toBe('Help me out.\n\nMeet at [location] soon.')
  })

  it('names the faction a reputation needs as the giver is named', () => {
    const req = [{ comparison: 'GreaterThan', standing_slug: 'hostile', faction_slug: 'wallaceklim' }]
    expect(rankNeeded({ giver: 'Wallace Klim' }, req)).toMatch(/with Wallace Klim$/)
  })

  it('warns about CrimeStat', () => {
    expect(missionDetail(rows().find((x) => x.title === 'Big bounty'), MISSION_DATA).warnings).toEqual(['Fails if you gain a CrimeStat.'])
  })

  it('leaves out a delivery list it cannot read, and says so in the console', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(missionDetail({ requirements_json: 'not json', source: 'contract' }).deliveries).toBeNull()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('shows the change to one reputation', () => {
    expect(repFocus({}, MISSION_DATA.rep_changes[1], 'affinity')).toBe('−250 Affinity')
    expect(repFocus({}, [], 'affinity')).toBeNull()
  })
})

describe('factions and reputation', () => {
  const GIVERS = [
    { display_name: 'Ruto', faction_slug: 'ruto', guild: null, focus: 'Smuggling', mission_type: 'Mercenary', systems: ['Stanton'], blueprint_count: 0, faction_name: 'Ruto', description: 'A crime lord' },
    { display_name: 'Ruto', faction_slug: 'ruto', mission_type: 'Delivery', systems: ['Pyro'], blueprint_count: 0 },
    { display_name: 'Headhunters', faction_slug: 'headhunters', mission_type: 'Bounty', systems: ['Pyro'], blueprint_count: 4 },
  ]

  it('makes one tile per faction, blueprint givers apart', () => {
    const { withBlueprints, others } = factionTiles(GIVERS)
    expect(withBlueprints.map((t) => t.name)).toEqual(['Headhunters'])
    expect(others[0]).toMatchObject({ name: 'Ruto', to: '/missions/faction/ruto', maker: 'Smuggling', note: 'Mercenary and Delivery missions in Stanton and Pyro', numbers: [] })
    expect(factionTiles(GIVERS, 'bounty').others).toEqual([])
  })

  it('lists faction reputations once each, and career reputations with counts', () => {
    expect(factionReputations(GIVERS)).toEqual([{ key: 'Ruto', label: 'Ruto', detail: 'Smuggling', to: '/missions/faction/ruto' }])
    expect(careerReputations(rows())).toEqual([{ key: 'affinity', label: 'Affinity', to: '/missions?rep=affinity', value: '1 mission' }])
  })

  it('counts missions and contracts, averaging only the ones that pay', () => {
    const n = Object.fromEntries(missionNumbers(rows()).map((x) => [x.label, x.value]))
    expect(n).toEqual({ Missions: '3', Contracts: '1', 'Average pay': '61,000 aUEC', Unlawful: '1', 'Once only': '1' })
  })
})
