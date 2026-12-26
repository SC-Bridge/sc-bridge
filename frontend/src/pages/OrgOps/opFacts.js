import { parseDate } from '../../lib/dates'
import { renderUrl } from '../../lib/renders'
import { syncDate } from '../Import/syncFacts'

// Pure rules for org ops: the ops list (Ops tab), the op page
// (/orgs/:slug/ops/:opId), the New op form and the join page (/join/:code).

export const STATUS_WORDS = {
  planning: 'Planning',
  active: 'Under way',
  completed: 'Finished',
  cancelled: 'Cancelled',
  archived: 'Archived',
}

/** The status in words; an unknown one is logged and read as planning. */
export function statusWord(status) {
  if (STATUS_WORDS[status]) return STATUS_WORDS[status]
  console.warn(`Org ops: unknown op status "${status}", shown as planning`)
  return STATUS_WORDS.planning
}

export const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'planning', label: 'Planning' },
  { value: 'active', label: 'Under way' },
  { value: 'completed', label: 'Finished' },
]

/** ?opStatus as one of the filters; anything else means all. */
export function readStatusFilter(value) {
  return STATUS_FILTERS.some((f) => f.value === value) ? value : ''
}

export const isOpen = (status) => status === 'planning' || status === 'active'

const plural = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`

/** "412,000 aUEC"; a figure that is not a number is null (left out). */
export function money(amount) {
  const n = Number(amount)
  if (!Number.isFinite(n)) return null
  return `${n.toLocaleString('en-US')} aUEC`
}

/** "14 Mar 2026, 8:00 pm" in the player's own time zone, or null. */
export const when = (value) => (value ? syncDate(value) : null)

/** One row per op for the Ops tab list. */
export function opRows(ops) {
  return (ops || []).map((op) => ({
    key: op.id,
    to: op.id,
    name: op.name,
    status: statusWord(op.status),
    open: isOpen(op.status),
    detail: [op.op_type_label, plural(Number(op.participant_count) || 0, 'player'), op.creator_name && `set up by ${op.creator_name}`]
      .filter(Boolean).join(', '),
    created: when(op.created_at),
  }))
}

/** What the signed-in player may do on this op. */
export function opPermissions(data, userId) {
  const { op, participants = [], callerRole } = data
  const isCreator = !!userId && op.created_by === userId
  const canManage = isCreator || callerRole === 'owner' || callerRole === 'admin'
  const isParticipant = participants.some((p) => p.user_id === userId && !p.left_at)
  const open = isOpen(op.status)
  return {
    isCreator,
    canManage,
    isParticipant,
    canJoin: open && !isParticipant,
    canLeave: open && isParticipant && !isCreator,
    canStart: canManage && op.status === 'planning',
    canComplete: canManage && op.status === 'active',
    canCancel: canManage && open,
    canShare: canManage && open,
    canLogEarning: isParticipant && op.status === 'active',
    canRate: isParticipant && op.status === 'completed',
  }
}

const ROLE_WORDS = { leader: 'Leader', member: 'Crew' }

/** Who is on the op, still-on first; each with the role in words and whether they left. */
export function crewRows(participants, userId) {
  return (participants || [])
    .filter((p) => {
      if (p.user_name) return true
      console.warn('Org ops: a participant with no name, left out', p)
      return false
    })
    .map((p) => ({
      key: p.id ?? p.user_id,
      userId: p.user_id,
      name: p.user_name,
      image: p.user_image || null,
      role: ROLE_WORDS[p.role] || 'Crew',
      left: p.left_at ? when(p.left_at) || 'earlier' : null,
      isYou: p.user_id === userId,
    }))
    .sort((a, b) => Number(!!a.left) - Number(!!b.left))
}

/** The op's ships; a ship with no name is left out and logged. */
export function shipRows(ships) {
  return (ships || [])
    .filter((s) => {
      if (s.custom_name || s.vehicle_name) return true
      console.warn('Org ops: a ship with no name, left out', s)
      return false
    })
    .map((s) => ({
      key: s.id,
      name: s.custom_name || s.vehicle_name,
      ship: s.custom_name && s.vehicle_name ? s.vehicle_name : null,
      slug: s.vehicle_slug || null,
      render: renderUrl(s.render, 512) || s.image_url || null,
      detail: [s.owner_name && `Flown by ${s.owner_name}`, s.role].filter(Boolean).join(', '),
    }))
}

/** Earnings rows and their total; a row with no amount is left out and logged. */
export function earningsSummary(earnings) {
  const rows = (earnings || [])
    .filter((e) => {
      if (Number.isFinite(Number(e.amount))) return true
      console.warn('Org ops: an earning with no amount, left out', e)
      return false
    })
    .map((e) => ({ key: e.id, amount: money(e.amount), who: e.logged_by_name || 'Someone', note: e.note || null }))
  const total = (earnings || []).reduce((s, e) => s + (Number.isFinite(Number(e.amount)) ? Number(e.amount) : 0), 0)
  return { rows, total: money(total) }
}

/** Payout rows: who gets what and whether it is paid. */
export function payoutRows(payouts) {
  return (payouts || [])
    .filter((p) => {
      if (p.user_name && Number.isFinite(Number(p.amount))) return true
      console.warn('Org ops: a payout with no name or amount, left out', p)
      return false
    })
    .map((p) => ({ key: p.user_id, userId: p.user_id, name: p.user_name, amount: money(p.amount), paid: !!p.paid }))
}

/** When the op was set up, started and finished, as facts. */
export function timeFacts(op) {
  return [
    { label: 'Set up', value: when(op.created_at) },
    { label: 'Started', value: when(op.started_at) },
    { label: 'Finished', value: when(op.completed_at) },
  ].filter((f) => f.value)
}

/** The full join link for a code. */
export const joinLink = (code, origin = window.location.origin) => `${origin}/join/${code}`

/** Whether a join link's time is up. */
export function linkExpired(expiresAt, now = Date.now()) {
  const d = parseDate(expiresAt)
  return !!d && d.getTime() <= now
}

/** A whole number of aUEC typed by the player, or null. */
export function parseAmount(text) {
  const t = String(text || '').replace(/[,\s]/g, '')
  if (!/^\d+$/.test(t)) return null
  const n = Number(t)
  return n >= 1 && n <= 999_999_999 ? n : null
}

export const RATING_CATEGORIES = [
  { key: 'reliability', label: 'Reliability', description: 'Shows up on time and follows through' },
  { key: 'skill', label: 'Skill', description: 'Good at their job on the op' },
  { key: 'communication', label: 'Communication', description: 'Answers, speaks clearly, keeps the crew in the loop' },
  { key: 'fairness', label: 'Fairness', description: 'Honest and fair with the crew and the take' },
]

export const SCORE_OPTIONS = [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: String(n) }))
