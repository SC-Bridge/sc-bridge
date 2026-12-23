// What the mission and faction pages show (UX overhaul plan 32). Pure.
// A mission page (/missions/:key) is one faction's mission type: what it
// asks, the rank each difficulty needs, the blueprints it rewards and the
// places it sends players. A faction page (/missions/faction/:slug) is the
// faction, its mission types (each a link to its mission page) and its board
// missions and contracts (each a link to the missions list, opened there).
import { CONTRACT_GIVERS, missionKind, missionTitleText, plural } from './missionsList'
import { GUILD_LABELS, RANKS, humanizeFactionSlug } from '../../lib/missionConstants'

const squash = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')

// ── Mission page ────────────────────────────────────────────────────────────

// Type names the game runs together or leaves as a code. "Soo2" has no
// meaning to read, so it is just a mission.
const TYPE_NAMES = {
  'tsg fullstrikeonstation': 'Station assault',
  shiprefueling: 'Ship refuelling',
  boardship: 'Board ship',
  'battaglia story1': 'Story mission',
  soo2: 'Mission',
}

// A kind or type's name, in sentence case like the missions list.
const typeName = (raw) => (raw ? TYPE_NAMES[String(raw).toLowerCase()] || missionKind(raw) : 'Mission')

export const missionTypeTitle = (gen) => typeName(gen?.mission_type)

// What each mission type asks of a player, where the game data has no words
// for it.
const TYPE_DESCRIPTIONS = {
  Recovery: 'Travel to a location and recover a lost item, then deliver it to the client.',
  'Recovery (Unlawful)': 'Recover items from restricted or contested areas. May involve illegal activity.',
  'Recovery + Combat': 'Recover an item from a hostile location. Expect armed resistance.',
  'Black Box Recovery': "Locate and retrieve a ship's black box flight recorder from a wreck site.",
  Elimination: 'Locate and eliminate a specific target at a known location.',
  'Ship Defense': 'Protect a friendly ship from incoming hostile waves.',
  'Defend Assets': 'Defend structures or cargo from attack until reinforcements arrive.',
  Escort: 'Escort a ship or convoy safely through dangerous space.',
  Patrol: 'Patrol a designated area and engage any hostile contacts.',
  'Ship Wave Attack': 'Engage and destroy waves of incoming hostile ships.',
  Ambush: 'Set up and execute an ambush on hostile forces.',
  Bounty: 'Track down and neutralize a bounty target.',
  'Bounty (FPS)': 'Hunt and eliminate a target on foot at a ground location.',
  'Data Recovery': 'Retrieve encrypted data from a terminal or device at a target location.',
  Investigation: 'Investigate a location and report findings back to the client.',
  'Missing Person': 'Search for a missing person and determine their fate.',
  'Cargo Recovery': 'Locate and recover lost cargo, then deliver it to the client.',
  'Mining (FPS)': 'Hand-mine resources at a designated location and deliver them.',
  'Mining (Ship)': 'Mine asteroids or surface deposits using a mining ship.',
  'Mining (Ground)': 'Mine surface deposits using a ground vehicle.',
  'Salvage (FPS)': 'Salvage materials from a wreck on foot.',
  'Salvage (Ship)': 'Salvage a derelict ship using salvage equipment.',
  Hauling: 'Transport cargo between two locations.',
  Delivery: 'Pick up a package and deliver it to the destination.',
  'Facility Raid': 'Assault a hostile facility and complete objectives inside.',
  'Animal Hunt': 'Track and eliminate dangerous wildlife.',
  'Hunt & Collect': 'Hunt animals and collect specimens for the client.',
  Assassination: 'Eliminate a high-value target.',
  'Ship Hijack': 'Board and take control of a target ship.',
  'Criminal Bounties': 'Eliminate criminal targets in open space.',
  Collection: 'Collect specific items and deliver them to the client.',
  'Resource Gathering': 'Gather resources from the environment and deliver them.',
}

export const typeDescription = (type) => TYPE_DESCRIPTIONS[type] || null

// "VeryEasy" → "Very easy".
const difficultyName = (d) => String(d).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/ (\w)/g, (_, c) => ` ${c.toLowerCase()}`)
const rankName = (n) => RANKS[n]?.name || `Rank ${n}`

function earns(tier) {
  const rewards = (tier.rep_rewards || []).filter((r) => r.amount)
  if (rewards.length > 0) {
    return rewards.map((r) => `Earns ${r.amount.toLocaleString()} reputation with ${humanizeFactionSlug(r.faction_slug)}`).join('; ')
  }
  return tier.rep_reward ? `Earns ${tier.rep_reward.toLocaleString()} reputation` : null
}

// Each difficulty: the rank it needs and the reputation it earns.
export function tierRows(tiers) {
  return (tiers || []).map((t) => ({
    key: t.difficulty,
    label: difficultyName(t.difficulty),
    detail: earns(t),
    value: rankName(t.min_rank),
  }))
}

const BLUEPRINT_KINDS = [['weapons', 'Weapons'], ['armour', 'Armour'], ['ammo', 'Ammo']]

// A name that is the game's class key ("gmni_smg_ballistic_01_mag"), not words.
const isCodeName = (name) => /^[a-z0-9]+(_[a-z0-9]+)+$/.test(name || '')

// Reward blueprints by kind, weapons first; each links to its blueprint.
// Blueprints the game names only by code are left out, counted per kind.
export function blueprintGroups(blueprints) {
  const known = new Set(BLUEPRINT_KINDS.map(([k]) => k))
  const all = blueprints || []
  const coded = all.filter((b) => isCodeName(b.name))
  if (coded.length) console.warn('Blueprint rewards named only by code, left out:', coded.map((b) => b.name))
  const groups = [...BLUEPRINT_KINDS, [null, 'Other']].map(([kind, title]) => {
    const mine = all.filter((b) => (kind ? b.type === kind : !known.has(b.type)))
    return {
      kind: kind || 'other',
      title,
      items: mine.filter((b) => !isCodeName(b.name)).map((b) => ({ ...b, to: `/crafting/${b.id}` })),
      unnamed: mine.filter((b) => isCodeName(b.name)).length,
    }
  })
  return groups.filter((g) => g.items.length + g.unnamed > 0)
}

// The kinds of place each mission type commonly sends players, and their
// location pages. The game data does not say which place a mission uses.
const TYPE_PLACES = {
  Mercenary: ['UGFs', 'ColonialOutpost', 'DCDelving'],
  Theft: ['UGFs', 'ColonialOutpost'],
  Recovery: ['Derelict', 'Caves'],
  'Recovery + Combat': ['UGFs', 'ColonialOutpost', 'Derelict'],
  'Recovery (Unlawful)': ['UGFs', 'ColonialOutpost'],
  Exploration: ['Caves', 'Derelict'],
  'Combined Ops': ['UGFs', 'DCDelving'],
  'Facility Raid': ['UGFs', 'ASDDelving', 'DCDelving'],
  'Bounty (FPS)': ['UGFs', 'ColonialOutpost', 'Caves'],
  Elimination: ['UGFs', 'ColonialOutpost', 'DCDelving'],
  Investigation: ['Derelict', 'Caves'],
  'Data Recovery': ['UGFs', 'ColonialOutpost'],
  'Missing Person': ['Caves', 'Derelict'],
}
const PLACE_NAMES = {
  UGFs: 'Bunkers', ColonialOutpost: 'Colonial outposts', DCDelving: 'Distribution centres',
  Caves: 'Caves', Derelict: 'Derelicts', ASDDelving: 'ASD facilities',
}

export function areaLocations(type) {
  return (TYPE_PLACES[type] || []).map((key) => ({ key, label: PLACE_NAMES[key], to: `/poi/${key}` }))
}

// ── Faction page ────────────────────────────────────────────────────────────

// A contract giver's name: the API names Wikelo "wikelo".
export function factionTitle(faction) {
  const slug = faction?.slug
  const name = faction?.display_name
  if (CONTRACT_GIVERS[slug] && (!name || name.toLowerCase() === slug)) return CONTRACT_GIVERS[slug]
  return name || humanizeFactionSlug(slug) || 'Faction'
}

function names(json, label) {
  if (!json) return null
  try {
    const list = JSON.parse(json)
    return Array.isArray(list) && list.length > 0 ? list.join(', ') : null
  } catch {
    console.warn(`[faction] ${label} could not be read`, json)
    return null
  }
}

const lawText = (v) => (v == null ? null : v ? 'Lawful' : 'Unlawful')

// The faction's facts, in words. FactList leaves out the ones it has not.
// A fact the game left blank or filled with "N/A" is left out.
const given = (v) => (v && !/^\s*n\/?a\s*$/i.test(v) ? v : null)

export function factionFacts(faction, systems) {
  return [
    { label: 'Guild', value: GUILD_LABELS[faction.guild] || null },
    { label: 'Focus', value: given(faction.focus) },
    { label: 'Led by', value: given(faction.leadership) },
    { label: 'Headquarters', value: given(faction.headquarters) },
    { label: 'Occupation', value: given(faction.occupation) },
    { label: 'Association', value: given(faction.association) },
    { label: 'Law', value: lawText(faction.is_lawful) },
    { label: 'Systems', value: systems?.length ? systems.join(', ') : null },
    { label: 'Allies', value: names(faction.allies_json, 'allies') },
    { label: 'Rivals', value: names(faction.enemies_json, 'rivals') },
  ]
}

const blueprintCount = (gen) => new Set((gen.blueprint_pools || []).flatMap((p) => (p.blueprints || []).map((b) => b.id))).size

function pay(amount, currency) {
  return amount > 0 ? `${amount.toLocaleString()} ${currency || 'aUEC'}` : null
}

// Words in a mission type's key that say how it differs from another of the
// same type ("headhunters_mercenary_fps" → "on foot"). Words that say
// nothing ("generator", "mercenary") are dropped.
const KEY_WORDS = {
  fps: 'on foot', fpsmining: 'mining on foot', groundmining: 'ground mining', shipmining: 'ship mining',
  shipsalvage: 'ship salvage', '2025content': '2025 content',
  generator: '', mercenary: '', resourcegathering: '',
}

function variantName(key) {
  const parts = String(key).toLowerCase().split('_')
  const words = (parts.length > 1 ? parts.slice(1) : parts).map((w) => {
    if (w in KEY_WORDS) return KEY_WORDS[w]
    const system = /^(stanton|pyro|nyx)(\d+)$/.exec(w)
    return system ? `${system[1].charAt(0).toUpperCase()}${system[1].slice(1)} ${system[2]}` : w
  })
  return words.filter(Boolean).join(' ')
}

// Every row the faction page lists, unfiltered. Mission types that share a
// name are told apart by their key. Board missions with neither briefing nor
// pay are stubs and are left out.
function allRows(data) {
  const gens = data.generators || []
  const named = new Map()
  for (const g of gens) named.set(missionTypeTitle(g), (named.get(missionTypeTitle(g)) || 0) + 1)
  const types = gens.map((g) => {
    const n = blueprintCount(g)
    const title = missionTypeTitle(g)
    const variant = named.get(title) > 1 ? variantName(g.key) : ''
    return {
      key: `gen-${g.key}`,
      label: variant ? `${title}, ${variant}` : title,
      to: `/missions/${encodeURIComponent(g.key)}`,
      detail: n > 0 ? plural(n, 'blueprint reward') : null,
      category: g.mission_type,
    }
  })
  const missions = [
    ...(data.contracts || []).map((c) => {
      const kind = missionKind(c.category)
      // The value column is for a figure; a reward in words (items, a paint)
      // goes under the title, where it can wrap on a phone.
      return {
        key: `contract-${c.id}`,
        label: missionTitleText(c.title) || 'Contract',
        to: `/missions?highlight=${c.id}`,
        detail: c.reward_text ? [kind, `Rewards ${c.reward_text}`].filter(Boolean).join('. ') : kind,
        value: c.reward_text ? null : pay(c.reward_amount),
        category: c.category,
      }
    }),
    ...(data.pu_missions || []).filter((m) => m.description || m.reward_amount > 0).map((m) => ({
      key: `pu-${m.id}`,
      label: missionTitleText(m.title) || 'Mission',
      to: `/missions?highlight=m-${m.id}`,
      detail: missionKind(m.category),
      value: pay(m.reward_amount, m.reward_currency),
      category: m.category,
    })),
  ]
  return { types, missions: foldRepeats(missions).sort((a, b) => a.label.localeCompare(b.label)) }
}

// The game repeats a mission once per planet or moon: one row each, as the
// missions list folds them. The row links to the first.
function foldRepeats(rows) {
  const byKey = new Map()
  for (const r of rows) {
    const key = `${r.label}|${r.value}|${r.category}`
    const seen = byKey.get(key)
    if (seen) seen.places++
    else byKey.set(key, { row: r, places: 1 })
  }
  return [...byKey.values()].map(({ row, places }) => (places > 1
    ? { ...row, detail: row.detail ? `${row.detail}, offered at ${plural(places, 'place')}` : `Offered at ${plural(places, 'place')}` }
    : row))
}

// The faction's mission types and missions, filtered by ?type: the raw
// category, as old links have it.
export function factionMissions(data, type = '') {
  const { types, missions } = allRows(data)
  const keep = (r) => !type || String(r.category).toLowerCase() === type.toLowerCase()
  return { types: types.filter(keep), missions: missions.filter(keep) }
}

export function factionTypeOptions(data) {
  const { types, missions } = allRows(data)
  const counts = new Map()
  for (const r of [...types, ...missions]) {
    if (r.category) counts.set(r.category, (counts.get(r.category) || 0) + 1)
  }
  const options = [...counts].map(([value, n]) => ({ value, label: `${typeName(value)} (${n})` }))
    .sort((a, b) => a.label.localeCompare(b.label))
  return [{ value: '', label: 'Any type' }, ...options]
}

// Where an old ?mission= link (the page's old slide-in panel) now leads.
export function oldMissionTarget(param) {
  const m = /^(gen|pu|contract)-(.+)$/.exec(param || '')
  if (!m) return null
  if (m[1] === 'gen') return `/missions/${encodeURIComponent(m[2])}`
  if (m[1] === 'pu') return `/missions?highlight=m-${m[2]}`
  return `/missions?highlight=${m[2]}`
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-/i

// The named reputation ranks, lowest first, with the reputation each needs.
// The game names only a few; the steps between are ids, left out.
export function rankRows(ladder) {
  return (ladder?.standings || []).filter((s) => s.name && !UUID.test(s.name)).map((s) => {
    const perks = s.perks?.length ? s.perks.map((p) => p.display_name || p.perk_name).join(', ') : s.perk_description
    let value = s.min_reputation.toLocaleString()
    if (s.is_gated) value += ', a locked rank'
    if (perks) value += `. ${perks}`
    return { label: s.name, value }
  })
}

// ── Faction of a mission ────────────────────────────────────────────────────

// Giver keys that name a faction differently from its page.
const GIVER_ALIASES = {
  covalexindependentcontractors: 'covalexshipping',
  civiliandefenseforceinitiative: 'cdf',
  civiliandefenseforce: 'cdf',
  blacjacsecurity: 'deadsaints',
  blacjac: 'deadsaints',
  mileseckhart: 'eckhartsecurity',
  mtprotectionservices: 'microtechprotectionservices',
  teciapacheco: 'twitchgang',
  bountyhunterguild: 'bountyhuntersguild',
  reccobattaglia: 'battaglia',
}

// The slugs with a faction page: every mission giver, and the contract givers.
export function factionSlugsOf(givers) {
  const slugs = new Set(Object.keys(CONTRACT_GIVERS))
  for (const g of givers || []) if (g.faction_slug) slugs.add(g.faction_slug)
  return slugs
}

// The faction page for a mission's giver key ("missiongiver_redwindlinehaul",
// "mileseckhart"), or null when it has none.
export function factionSlugFor(giverKey, known) {
  if (!giverKey || !known) return null
  const key = squash(String(giverKey).replace(/^missiongiver_/i, ''))
  for (const slug of [key, GIVER_ALIASES[key]]) {
    if (slug && known.has(slug)) return slug
  }
  return null
}
