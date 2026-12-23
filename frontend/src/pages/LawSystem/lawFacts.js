// Pure rules for /law (UX overhaul plan 39). Infractions come from the game
// with internal trigger codes (KillActor, State_WeaponDrawn); they are shown
// in words (Gavin's call). A jurisdiction shows only the infractions it
// changes (Gavin's call): staging has two changes in all, both in Klescher.

const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`
const byName = (a, b) => a.name.localeCompare(b.name)

function parseJson(raw, what) {
  if (raw == null || raw === '') return null
  if (typeof raw !== 'string') return raw
  try {
    return JSON.parse(raw)
  } catch {
    console.warn(`[law] ${what} is not readable, left out`, raw)
    return null
  }
}

// "State_WeaponDrawn" → "Weapon drawn"; "HighBDLUnconscious" → "High BDL unconscious".
function codeToWords(code) {
  const words = String(code)
    .replace(/^State_/, '')
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => (/^[A-Z]{2,}$/.test(w) ? w : i === 0 ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()))
  return words.join(' ')
}

export function triggerWords(raw) {
  const list = parseJson(raw, 'A trigger list')
  return Array.isArray(list) ? list.map(codeToWords) : []
}

export function formatHours(hours) {
  if (!hours || hours <= 0) return null
  const days = Math.floor(hours / 24)
  const rest = hours % 24
  const parts = []
  if (days) parts.push(plural(days, 'day'))
  if (rest) parts.push(plural(rest, 'hour'))
  return parts.join(' ')
}

export function formatSeconds(seconds) {
  if (!seconds || seconds <= 0) return null
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  const parts = []
  if (h) parts.push(plural(h, 'hour'))
  if (m) parts.push(plural(m, 'minute'))
  if (s && !h) parts.push(plural(s, 'second'))
  return parts.join(' ')
}

const times = (v) => `×${Number(v).toLocaleString()}`

export function infractionFacts(i) {
  return [
    { label: 'Felony merits to clear it', value: i.felony_merits > 0 ? i.felony_merits.toLocaleString() : null },
    { label: 'Stays on your record for', value: formatHours(i.lifetime) },
    { label: 'Cool-off before it can happen again', value: formatSeconds(i.cool_off_time) },
    { label: 'Escalated fine', value: i.escalated_fine_multiplier && i.escalated_fine_multiplier !== 1 ? times(i.escalated_fine_multiplier) : null },
  ]
}

// One jurisdiction change in words.
export function overrideText(raw) {
  const o = parseJson(raw, 'A jurisdiction change') || {}
  const parts = Object.entries(o).map(([k, v]) => {
    if (k === 'escalatedPaymentFineMultiplier') return `escalated fine ${times(v)}`
    if (k === 'fine') return `fine ${Number(v).toLocaleString()} aUEC`
    const label = k.replace(/([A-Z])/g, ' $1').toLowerCase().trim()
    return `${label} ${typeof v === 'number' ? v.toLocaleString() : v}`
  })
  return parts.length ? parts.join(', ') : 'enforced its own way'
}

const SEVERITIES = [
  { key: 'felony', title: 'Felonies', test: (s) => s === 'felony' },
  { key: 'misdemeanor', title: 'Misdemeanors', test: (s) => s !== 'felony' },
]

// Felonies, then misdemeanors, each by name. A name the game repeats gets a
// line telling its entries apart: triggers and escalated fine.
export function infractionGroups(data, search) {
  const q = (search || '').toLowerCase().trim()
  const all = (data?.infractions || []).filter((i) => i?.name)
  const counts = {}
  for (const i of all) counts[i.name] = (counts[i.name] || 0) + 1
  const changes = {}
  for (const ov of data?.overrides || []) {
    ;(changes[ov.infraction_id] ||= []).push({ key: ov.id, text: `${ov.jurisdiction_name}: ${overrideText(ov.overrides_json)}` })
  }
  const rows = all.map((i) => {
    const triggers = triggerWords(i.triggers_json)
    let detail
    if (counts[i.name] > 1) {
      const bits = []
      if (triggers.length) bits.push(`Triggered by ${triggers.join(', ').toLowerCase()}`)
      const esc = infractionFacts(i)[3].value
      if (esc) bits.push(`${bits.length ? 'escalated' : 'Escalated'} fine ${esc}`)
      detail = bits.join(', ') || undefined
    }
    return { key: i.id, name: i.name, severity: i.severity, raw: i, triggers, detail, changes: changes[i.id] || [] }
  })
  const matches = (r) => !q || [r.name, r.raw.description, r.severity, ...r.triggers]
    .some((t) => t && String(t).toLowerCase().includes(q))
  const shown = rows.filter(matches).sort(byName)
  return SEVERITIES
    .map((s) => ({ key: s.key, title: s.title, rows: shown.filter((r) => s.test(r.severity)) }))
    .filter((g) => g.rows.length)
}

// Each jurisdiction by name: its facts and only the infractions it changes.
export function jurisdictionRows(data, search) {
  const q = (search || '').toLowerCase().trim()
  const list = (data?.jurisdictions || []).filter((j) => j?.name)
  const byUuid = Object.fromEntries(list.map((j) => [j.uuid, j]))
  return list
    .filter((j) => !q || j.name.toLowerCase().includes(q))
    .sort(byName)
    .map((j) => {
      const parent = j.respects_parent_laws ? byUuid[j.parent_uuid]?.name : null
      return {
        key: j.id,
        name: j.name,
        detail: j.is_prison ? 'Prison' : parent ? `Follows ${parent} law` : undefined,
        facts: [
          { label: 'Base fine', value: j.base_fine > 0 ? `${j.base_fine.toLocaleString()} aUEC` : null },
          { label: 'Most stolen goods you can carry', value: j.max_stolen_goods_scu > 0 ? `${j.max_stolen_goods_scu.toLocaleString()} SCU` : null },
          { label: 'Prison', value: j.is_prison ? 'Yes' : null },
          { label: 'Follows the laws of', value: parent || null },
        ],
        changes: (data?.overrides || [])
          .filter((ov) => ov.jurisdiction_id === j.id)
          .map((ov) => ({ key: ov.id, name: ov.infraction_name, text: overrideText(ov.overrides_json) })),
      }
    })
}

export const count = plural
