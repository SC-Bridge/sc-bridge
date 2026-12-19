// What the missions list shows (UX overhaul plan 31). Pure.
// Missions and NPC contracts become one list of rows; rows the game repeats
// per planet are folded into one; filters, sort and pages come from the
// address. The location page (plan 30) shares missionKind and
// tidyMissionTitle.
import {
  cleanMissionDescription, humanizeMissionStem, sentenceCaseTitle, humanizeMissionGiverSlug,
  deriveRepScopeSlugs, humanizeScopeSlug, formatRepRequirement, formatRepSize, GUILD_LABELS,
} from '../../lib/missionConstants'

export const PAGE_SIZE = 50

const capitalise = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)
const auec = (n) => `${Math.round(n).toLocaleString()} aUEC`
export const plural = (n, one, many = `${one}s`) => `${Number(n).toLocaleString()} ${n === 1 ? one : many}`

// ── Mission kinds ───────────────────────────────────────────────────────────

// The data mixes plain words ("mercenary"), file-name stems
// ("missiontype.delivery"), run-together words ("bountyhunter") and the
// contracts' own names ("Small Items"). Several mean the same kind.
const KIND_NAMES = {
  bountyhunter: 'Bounty hunter', servicebeacon: 'Service beacon', ecn: 'ECN',
  search: 'Search and rescue', 'search & rescue': 'Search and rescue',
  'small items': 'Collection', standard: 'Collection', 'waste disposal': 'Collection',
  'vehicle delivery': 'Delivery', 'synced assassination': 'Bounty',
  'navy patrol training': 'Navy patrol', unknown: 'Other',
}

// A mission's kind in words.
export function missionKind(raw) {
  if (!raw) return null
  const key = String(raw).toLowerCase().replace(/^missiontype\./, '').trim()
  if (KIND_NAMES[key]) return KIND_NAMES[key]
  const hauling = key.match(/^hauling_(\w+)$/)
  if (hauling) return `${capitalise(hauling[1])} hauling`
  return capitalise(key.replace(/[_.]+/g, ' ').replace(/\s+/g, ' '))
}

// Kinds compare without case, and "&" reads as "and" ("Search & Rescue" from
// an old link is "Search and rescue").
const kindKey = (s) => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/\s+/g, ' ').trim()

// ── Titles ──────────────────────────────────────────────────────────────────

// The placeholders the game fills in at play time that a title can do
// without: the rank prefix, the cargo grade and the bounty target's name.
const PLACEHOLDERS = [
  [/^\{ReputationRank\}\s*Rank\s*-\s*/, ''],
  [/\{CargoGradeToken\}\s*/g, ''],
  [/\s*(?::|\bFor)\s*\{TargetName\}/g, ''],
]
// "Direct Cargo Haul" → "Direct cargo haul"; "(HRT)" stays.
const sentence = (s) => s.split(' ').map((w, i) => (i > 0 && /^[A-Z][a-z]+$/.test(w) ? w.toLowerCase() : w)).join(' ')

// A mission's title for people, or null when it has none: a title the game
// never filled in is its localisation key ("{DataHeistTitle_VH}"), and a
// placeholder this doesn't know can't be shown.
export function tidyMissionTitle(raw) {
  const title = raw?.trim()
  if (!title || /^\{[^}]*\}$/.test(title) || title.startsWith('@')) return null
  if (!title.includes('{')) return capitalise(title)
  let tidy = title
  for (const [find, put] of PLACEHOLDERS) tidy = tidy.replace(find, put)
  tidy = tidy.replace(/\s+/g, ' ').trim()
  if (!tidy || tidy.includes('{')) return null
  return capitalise(sentence(tidy))
}

// A placeholder the game fills in, in brackets: "{Creature}" → "[creature]".
const bracketed = (s) => s.replace(/\{([A-Za-z0-9_]+)\}/g, (_, name) =>
  `[${name.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()}]`)

// The title a row shows. Stems the pipeline couldn't resolve
// ("dataheist_unlawful_vh_stanton1") are put into words; a template's
// placeholders are tidied, or shown in brackets.
export function missionTitleText(raw) {
  if (!raw) return null
  const text = sentenceCaseTitle(humanizeMissionStem(raw))
  if (!String(text).includes('{')) return text
  return tidyMissionTitle(text) || bracketed(text)
}

// ── Rows ────────────────────────────────────────────────────────────────────

export const SOURCES = {
  contract: 'Contracts',
  mission_board: 'Mission board',
  service_beacon: 'Service beacons',
  dynamic: 'Missions',
}
const SOURCE_ONE = { contract: 'Contract', mission_board: 'Mission board', service_beacon: 'Service beacon', dynamic: 'Mission' }
export const CONTRACT_GIVERS = { wikelo: 'Wikelo', gfs: "Gilly's Flight School", ruto: 'Ruto' }

// Missions and contracts in one shape. missionData is /gamedata/missions.
export function missionEntries(contracts, missionData) {
  const rows = []
  for (const c of contracts || []) {
    rows.push({
      id: `c-${c.id}`,
      mission_id: null,
      contract_id: c.id,
      rawTitle: c.title,
      title: missionTitleText(c.title),
      description: c.description,
      source: 'contract',
      category: c.category,
      giver: CONTRACT_GIVERS[c.giver_slug] || c.giver_slug || null,
      giver_slug: c.giver_slug || null,
      giver_key: c.giver_slug || null,
      reward_amount: c.reward_amount || 0,
      reward_text: c.reward_text || null,
      reward_vehicle_slug: c.reward_vehicle_slug || null,
      reward_item_uuid: c.reward_item_uuid || null,
      is_unlawful: false,
      requirements_json: c.requirements_json || null,
      sequence_num: c.sequence_num ?? null,
      notes: c.notes || null,
      contract_key: c.contract_key || null,
      rep_scopes: [],
    })
  }
  for (const m of missionData?.missions || []) {
    rows.push({
      id: `m-${m.id}`,
      mission_id: m.id,
      contract_id: null,
      rawTitle: m.title,
      title: missionTitleText(m.title),
      description: m.description,
      source: m.availability || 'dynamic',
      category: m.category,
      giver: humanizeMissionGiverSlug(m.giver_name),
      giver_slug: m.giver_slug || null,
      giver_key: m.giver_name || null,
      min_reputation: m.min_reputation ?? null,
      reward_amount: m.reward_amount || 0,
      reward_max: m.reward_max || 0,
      is_dynamic_reward: m.is_dynamic_reward === 1,
      has_standing_bonus: m.has_standing_bonus === 1,
      // Cash is aUEC; any other currency (Merits, MG Scrip) is an amount of it.
      reward_text: m.reward_currency && !['UEC', 'aUEC'].includes(m.reward_currency) && (m.reward_amount || 0) > 0
        ? `${m.reward_amount.toLocaleString()} ${m.reward_currency}`
        : null,
      is_unlawful: !m.is_lawful,
      type_slug: m.type_slug || null,
      rep_summary: m.rep_summary || null,
      rep_fail: m.rep_fail || null,
      rep_abandon: m.rep_abandon || null,
      rep_scopes: deriveRepScopeSlugs(missionData?.rep_changes?.[m.id], m.rep_fail, m.rep_abandon),
      time_limit_minutes: m.time_limit_minutes ?? null,
      max_players: m.max_players ?? null,
      once_only: m.once_only === 1,
      fail_if_criminal: m.fail_if_criminal === 1,
      available_in_prison: m.available_in_prison === 1,
      wanted_level_min: m.wanted_level_min || 0,
      wanted_level_max: m.wanted_level_max || 0,
      buy_in_amount: m.buy_in_amount || 0,
      location_ref: m.location_ref ?? null,
      locality: m.locality ?? null,
      is_template: m.is_template === 1,
    })
  }
  return rows
}

// The game repeats a mission once per planet or moon. Rows with the same
// title, pay, kind and rank fold into one, which takes the first giver any
// of them has. ids keeps every folded row's id, so a link to any of them
// (?highlight=m-id) finds the row.
export function foldVariants(rows) {
  const byKey = new Map()
  for (const r of rows) {
    const key = `${r.title || ''}|${r.reward_amount}|${r.category || ''}|${r.min_reputation ?? ''}`
    const seen = byKey.get(key)
    if (seen) {
      seen.variants++
      seen.ids.push(r.id)
      if (!seen.giver && r.giver) seen.giver = r.giver
      if (!seen.giver_slug && r.giver_slug) seen.giver_slug = r.giver_slug
      if (!seen.giver_key && r.giver_key) seen.giver_key = r.giver_key
    } else {
      byKey.set(key, { ...r, variants: 1, ids: [r.id] })
    }
  }
  return [...byKey.values()]
}

// ── Filters, sort, pages ────────────────────────────────────────────────────

export const DEFAULTS = {
  q: '', view: 'all', source: '', cat: '', type: '', giver: '', rep: '', guild: '',
  pay: '', sort: 'name', dir: '', group: '', templates: '', page: '',
}

export const PAY_OPTIONS = [
  { value: '', label: 'Any pay' },
  ...[10000, 25000, 50000, 100000].map((n) => ({ value: String(n), label: auec(n) })),
]

export const SORT_OPTIONS = [
  { value: 'name-asc', label: 'Name, A to Z' },
  { value: 'reward-desc', label: 'Pay, highest first' },
  { value: 'reward-asc', label: 'Pay, lowest first' },
  { value: 'giver-asc', label: 'Faction, A to Z' },
  { value: 'rep-asc', label: 'Rank needed, lowest first' },
]

// The sort the address asks for: name ascending, anything else descending,
// unless it says.
export function sortChoice(f) {
  const sort = ['name', 'reward', 'giver', 'rep'].includes(f.sort) ? f.sort : 'name'
  const dir = f.dir === 'asc' || f.dir === 'desc' ? f.dir : sort === 'name' ? 'asc' : 'desc'
  return { sort, dir, value: `${sort}-${dir}` }
}

function matches(r, f) {
  if (!f.templates && r.is_template) return false
  if (f.source && r.source !== f.source) return false
  if (f.cat) {
    const want = kindKey(f.cat)
    if (kindKey(missionKind(r.category)) !== want && kindKey(r.category) !== want) return false
  }
  if (f.type && r.type_slug !== f.type && r.type_slug !== `missiontype-${f.type.replace(/^missiontype-/, '')}`) return false
  if (f.giver && r.giver !== f.giver) return false
  if (f.rep && !(r.rep_scopes || []).includes(f.rep)) return false
  if (f.guild) {
    const g = f.guild.toLowerCase()
    if (![r.giver, r.giver_slug, r.contract_key].some((v) => v && v.toLowerCase().includes(g))) return false
  }
  if (f.pay && !(r.reward_amount >= Number(f.pay))) return false
  if (f.q?.trim()) {
    const q = f.q.trim().toLowerCase()
    if (![r.title, r.rawTitle, r.description, r.giver].some((v) => v && String(v).toLowerCase().includes(q))) return false
  }
  return true
}

function compare(sort) {
  const title = (a, b) => (a.title || '').localeCompare(b.title || '')
  switch (sort) {
    case 'giver': return (a, b) => (a.giver || '~').localeCompare(b.giver || '~') || title(a, b)
    case 'rep': return (a, b) => (a.min_reputation ?? 999) - (b.min_reputation ?? 999) || title(a, b)
    case 'reward': return (a, b) => a.reward_amount - b.reward_amount || title(a, b)
    default: return title
  }
}

// The rows to show, in order. rows: folded rows.
export function filterMissions(rows, f) {
  const { sort, dir } = sortChoice(f)
  const by = compare(sort)
  const sign = dir === 'asc' ? 1 : -1
  return rows.filter((r) => matches(r, f)).sort((a, b) => by(a, b) * sign)
}

// The row a link opens: ?highlight=<contract id> (an armour set's page) or
// ?highlight=m-<mission id> (a faction's page), folded or not. null if none.
export function highlightedRow(rows, highlight) {
  if (!highlight) return null
  const id = /^\d+$/.test(highlight) ? `c-${highlight}` : highlight
  return rows.find((r) => r.id === id || r.ids?.includes(id)) || null
}

// The page to show. A highlighted row opens on its own page unless the
// address names one.
export function pageOf(rows, f, highlight) {
  const count = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  let page = parseInt(f.page, 10)
  const target = page ? null : highlightedRow(rows, highlight)
  if (target) page = Math.floor(rows.indexOf(target) / PAGE_SIZE) + 1
  page = Math.min(Math.max(page || 1, 1), count)
  return { page, count, rows: rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) }
}

// Rows by faction, the biggest first; rows with no giver last.
export function groupByGiver(rows) {
  const groups = new Map()
  for (const r of rows) {
    const key = r.giver || ''
    if (!groups.has(key)) groups.set(key, { key: key || 'none', giver: r.giver || null, rows: [] })
    groups.get(key).rows.push(r)
  }
  return [...groups.values()].sort((a, b) =>
    (!a.giver) - (!b.giver) || b.rows.length - a.rows.length || (a.giver || '').localeCompare(b.giver || ''))
}

// ── Filter options ──────────────────────────────────────────────────────────

const counted = (map) => [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))

// Options for the Faction, Type and Source filters, from the rows the
// templates setting shows. A value in the address that no row has is still
// offered, so the Select shows what is set.
export function filterOptions(rows, f) {
  const shown = rows.filter((r) => f.templates || !r.is_template)
  const givers = new Map()
  const kinds = new Map()
  const sources = new Map()
  for (const r of shown) {
    if (r.giver) givers.set(r.giver, (givers.get(r.giver) || 0) + 1)
    const kind = missionKind(r.category)
    if (kind) kinds.set(kind, (kinds.get(kind) || 0) + 1)
    sources.set(r.source, (sources.get(r.source) || 0) + 1)
  }
  const options = (map, any, current) => {
    const list = counted(map).map(([value, n]) => ({ value, label: `${value} (${n.toLocaleString()})` }))
    if (current && !list.some((o) => kindKey(o.value) === kindKey(current))) list.push({ value: current, label: current })
    return [{ value: '', label: any }, ...list]
  }
  const wanted = [kindKey(f.cat), kindKey(missionKind(f.cat))]
  const kindValue = f.cat ? (counted(kinds).find(([k]) => wanted.includes(kindKey(k)))?.[0] || f.cat) : ''
  return {
    givers: options(givers, 'Any faction', f.giver),
    kinds: options(kinds, 'Any type', kindValue),
    kindValue,
    sources: sources.size > 1
      ? [{ value: '', label: 'Missions and contracts' }, ...counted(sources).map(([s, n]) => ({ value: s, label: `${SOURCES[s] || capitalise(s)} (${n.toLocaleString()})` }))]
      : null,
  }
}

// The filters set by a link that have no control of their own (a mission
// type, a reputation, a guild), in words.
export function linkedFilters(f) {
  const out = []
  if (f.type) out.push(`of the type ${missionKind(f.type.replace(/^missiontype-/, ''))}`)
  if (f.rep) out.push(`that change ${humanizeScopeSlug(f.rep)} reputation`)
  if (f.guild) out.push(`from ${f.guild}`)
  return out
}

// ── One row ─────────────────────────────────────────────────────────────────

// What a row pays, in words, or null.
export function payText(r) {
  if (r.reward_text) return r.reward_text
  if (r.reward_amount > 0) {
    return r.reward_max > r.reward_amount
      ? `${r.reward_amount.toLocaleString()}–${auec(r.reward_max)}`
      : auec(r.reward_amount)
  }
  if (r.is_dynamic_reward) return 'Pay varies'
  return null
}

// The reputation a mission needs, short: "Rank 3", "Outsider or higher", or
// "Open to all". requirements: rep_requirements[mission_id].
export function rankNeeded(r, requirements) {
  if (r.min_reputation > 0) return `Rank ${r.min_reputation}`
  // The requirement names its faction by slug ("wallaceklim"); the row names
  // the giver as people know it ("Wallace Klim").
  const squash = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')
  for (const req of requirements || []) {
    const fmt = formatRepRequirement(req)
    if (!fmt) continue
    const giverIsFaction = r.giver && squash(r.giver) === squash(req.faction_slug)
    if (fmt.label) {
      return giverIsFaction ? fmt.label.replace(/ with .*$/, ` with ${r.giver}`) : fmt.label
    }
    const higher = req.comparison === 'GreaterThanOrEqualTo' || req.comparison === 'GreaterThan'
    return `${fmt.standing}${higher ? ' or higher' : ''} with ${giverIsFaction ? r.giver : fmt.faction}`
  }
  if (r.min_reputation === 0) return 'Open to all'
  return null
}

const SYSTEMS = ['Stanton', 'Pyro', 'Nyx']
function systemOf(r) {
  const v = String(r.location_ref || r.locality || '').toLowerCase()
  return SYSTEMS.find((s) => v.includes(s.toLowerCase())) || null
}

function players(n) {
  if (n == null) return null
  if (n === 1) return 'Solo'
  if (n === -1) return 'No limit'
  if (n > 50) return 'Server event'
  if (n >= 2) return `Up to ${n}`
  return null
}

const signed = (n) => `${n < 0 ? '−' : '+'}${Math.abs(n).toLocaleString()}`

// What failing or abandoning costs, per reputation: "Security −250,
// Affinity −100". changes: rep_changes[mission_id].
function repCost(changes, event, summary) {
  let rows = (changes || []).filter((c) => c.event === event)
  if (rows.length === 0 && summary) {
    const re = /\s*([a-zA-Z_]+)\s*:\s*([+-])\s*([a-zA-Z]+)\s*/g
    let m
    while ((m = re.exec(summary)) !== null) {
      rows.push({ scope_slug: m[1].toLowerCase(), size_code: m[3].toUpperCase(), direction: m[2] === '-' ? 'negative' : 'positive' })
    }
  }
  rows = rows.map((c) => {
    const amount = typeof c.rep_amount === 'number' ? signed(c.rep_amount) : formatRepSize(c.size_code, c.direction)
    return amount ? `${humanizeScopeSlug(c.scope_slug) || c.scope_slug} ${amount}` : null
  }).filter(Boolean)
  return rows.length ? rows.join(', ') : null
}

// The change to one reputation (?rep=scope) a mission makes when it fails.
export function repFocus(r, changes, scope) {
  if (!scope) return null
  const rows = (changes || []).filter((c) => c.scope_slug === scope)
  const row = rows.find((c) => c.event === 'fail') || rows[0]
  if (!row) return null
  const amount = typeof row.rep_amount === 'number' ? signed(row.rep_amount) : formatRepSize(row.size_code, row.direction)
  return amount ? `${amount} ${humanizeScopeSlug(scope)}` : null
}

// The briefing for people. A paragraph that is only a placeholder the game
// fills in ("{Itinerary}") is dropped; one inside a sentence is bracketed.
function briefingText(raw) {
  const text = cleanMissionDescription(raw)
  if (!text) return null
  const kept = text.split(/\n{2,}/).map((p) => p.trim()).filter((p) => p && !/^\{[A-Za-z0-9_]+\}$/.test(p))
  return kept.length ? bracketed(kept.join('\n\n')) : null
}

function deliveries(json) {
  if (!json) return null
  if (json === 'random') return 'random'
  try {
    const list = JSON.parse(json)
    return Array.isArray(list) && list.length ? list.filter((x) => x?.item).map((x) => `${x.quantity ?? 1} × ${x.item}`) : null
  } catch {
    console.warn('[missions] delivery list is not readable', json)
    return null
  }
}

// Everything a row shows when open. ctx: { prerequisites, rep_requirements,
// rep_changes } from /gamedata/missions.
export function missionDetail(r, ctx = {}) {
  const isMission = r.source !== 'contract' && r.mission_id != null
  const changes = isMission ? ctx.rep_changes?.[r.mission_id] : null
  const facts = [
    { label: 'Source', value: SOURCE_ONE[r.source] || null },
    { label: 'Type', value: missionKind(r.category) },
    { label: 'System', value: systemOf(r) },
    { label: 'Pay', value: payText(r) },
    { label: 'Standing bonus', value: r.has_standing_bonus ? 'Yes' : null },
    { label: 'Buy-in', value: r.buy_in_amount > 0 ? auec(r.buy_in_amount) : null },
    { label: 'Time limit', value: r.time_limit_minutes != null ? plural(r.time_limit_minutes, 'minute') : null },
    { label: 'Players', value: players(r.max_players) },
    { label: 'Can be repeated', value: r.once_only ? 'No, once only' : null },
    { label: 'Offered in prison', value: r.available_in_prison ? 'Yes' : null },
    { label: 'Legal', value: isMission ? (r.is_unlawful ? 'No, unlawful' : 'Yes') : null },
    { label: 'Reputation needed', value: isMission ? rankNeeded(r, ctx.rep_requirements?.[r.mission_id]) : null },
    { label: 'Reputation on success', value: r.rep_summary ? formatRepSize(r.rep_summary, 'positive') : null },
    { label: 'Reputation if failed', value: isMission ? repCost(changes, 'fail', r.rep_fail) : null },
    { label: 'Reputation if abandoned', value: isMission ? repCost(changes, 'abandon', r.rep_abandon) : null },
    { label: 'Step in chain', value: r.sequence_num != null ? String(r.sequence_num) : null },
    { label: 'Offered at', value: r.variants > 1 ? plural(r.variants, 'place') : null },
  ]
  const warnings = []
  if (r.fail_if_criminal) warnings.push('Fails if you gain a CrimeStat.')
  if (r.wanted_level_min > 0) warnings.push(`Needs a CrimeStat of ${r.wanted_level_min} or more.`)
  if (r.wanted_level_max > 0 && r.wanted_level_max < 99) warnings.push(`Not offered above CrimeStat ${r.wanted_level_max}.`)
  const reward = r.reward_vehicle_slug
    ? { label: r.reward_text || 'The reward ship', to: `/ships/${encodeURIComponent(r.reward_vehicle_slug)}` }
    : r.reward_item_uuid
      ? { label: r.reward_text || 'The reward item', to: `/loot/${encodeURIComponent(r.reward_item_uuid)}/detail` }
      : null
  const prereqs = isMission ? (ctx.prerequisites?.[r.mission_id] || []).map((p) => missionTitleText(p.title)).filter(Boolean) : []
  return {
    briefing: briefingText(r.description),
    notes: r.notes,
    facts,
    warnings,
    reward,
    deliveries: deliveries(r.requirements_json),
    prerequisites: prereqs,
    reputations: (r.rep_scopes || []).map((slug) => ({ key: slug, label: humanizeScopeSlug(slug), to: `/missions?rep=${encodeURIComponent(slug)}` })),
  }
}

// ── Factions and reputation ─────────────────────────────────────────────────

const slugOf = (g) => g.faction_slug || String(g.display_name || '').toLowerCase().replace(/\s+/g, '')
const listWords = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

// The factions that give missions, one per name, each linking to its page.
// q filters by name, focus or mission type. { withBlueprints, others }
export function factionTiles(givers, q = '') {
  const byName = new Map()
  for (const g of givers || []) {
    const name = g.display_name || g.generator_key
    if (!name) continue
    if (!byName.has(name)) {
      byName.set(name, { key: name, name, slug: slugOf(g), guild: GUILD_LABELS[g.guild] || null, focus: g.focus || null, types: [], systems: new Set(), blueprints: 0 })
    }
    const f = byName.get(name)
    if (g.mission_type && !f.types.includes(g.mission_type)) f.types.push(g.mission_type)
    for (const s of (g.systems || []).filter(Boolean)) f.systems.add(s)
    f.blueprints += g.blueprint_count || 0
  }
  const needle = q.trim().toLowerCase()
  const tiles = [...byName.values()]
    .filter((f) => !needle || [f.name, f.focus, ...f.types].some((v) => v && v.toLowerCase().includes(needle)))
    .map((f) => ({
      key: f.key,
      name: f.name,
      to: `/missions/faction/${encodeURIComponent(f.slug)}`,
      maker: [f.guild, f.focus].filter(Boolean).join(', ') || null,
      note: [
        f.types.length ? `${listWords(f.types)} missions` : null,
        f.systems.size ? `in ${listWords([...f.systems])}` : null,
      ].filter(Boolean).join(' ') || null,
      numbers: f.blueprints > 0 ? [{ label: 'Blueprints', value: f.blueprints.toLocaleString() }] : [],
      blueprints: f.blueprints,
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
  return { withBlueprints: tiles.filter((t) => t.blueprints > 0), others: tiles.filter((t) => t.blueprints === 0) }
}

// Factions whose reputation a player builds, each linking to its page.
export function factionReputations(givers) {
  const seen = new Set()
  const rows = []
  for (const g of givers || []) {
    if (!g.faction_name || !g.description || !g.display_name || seen.has(g.display_name)) continue
    seen.add(g.display_name)
    rows.push({ key: g.display_name, label: g.display_name, detail: g.focus || null, to: `/missions/faction/${encodeURIComponent(slugOf(g))}` })
  }
  return rows
}

// Career reputations (Affinity, Security, …) with how many missions change
// each, linking to those missions. rows: folded rows.
export function careerReputations(rows) {
  const counts = new Map()
  for (const r of rows) {
    if (r.is_template) continue
    for (const slug of r.rep_scopes || []) counts.set(slug, (counts.get(slug) || 0) + 1)
  }
  return [...counts.entries()]
    .map(([slug, n]) => ({ key: slug, label: humanizeScopeSlug(slug), to: `/missions?rep=${encodeURIComponent(slug)}`, value: plural(n, 'mission'), n }))
    .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label))
    .map(({ n, ...row }) => row)
}

// The numbers over the list (templates left out, as the list does).
export function missionNumbers(rows) {
  const shown = rows.filter((r) => !r.is_template)
  const missions = shown.filter((r) => r.source !== 'contract')
  const paid = shown.filter((r) => r.reward_amount > 0)
  return [
    { label: 'Missions', value: missions.length.toLocaleString() },
    { label: 'Contracts', value: (shown.length - missions.length).toLocaleString() },
    { label: 'Average pay', value: paid.length ? auec(paid.reduce((s, r) => s + r.reward_amount, 0) / paid.length) : null },
    { label: 'Unlawful', value: shown.filter((r) => r.is_unlawful).length.toLocaleString() },
    { label: 'Once only', value: shown.filter((r) => r.once_only).length.toLocaleString() },
  ]
}
