// Pure rules for /settings (UX overhaul plan 52).

import { FONT_PRESETS } from '../../hooks/useFontPreference'

const SAMPLE = 'The quick brown fox jumps over the lazy dog.'

export const FONT_CHOICES = [
  { value: 'default', label: 'Archivo', description: 'The site’s own typeface' },
  { value: 'lexend', label: 'Lexend', description: 'Made for easier, faster reading' },
  { value: 'atkinson', label: 'Atkinson Hyperlegible', description: 'Every letter shaped to be told apart' },
  { value: 'opendyslexic', label: 'OpenDyslexic', description: 'Heavier bottoms so letters don’t flip or swap' },
].map((f) => ({ ...f, preview: SAMPLE, previewStyle: { fontFamily: FONT_PRESETS[f.value].body } }))

export const PRIVACY_CHOICES = [
  { value: 'off', label: 'Off', description: 'Show real dollar values everywhere' },
  { value: 'hidden', label: 'Hidden', description: 'Show ••• in place of dollar values' },
  { value: 'stealth', label: 'Stealth', description: 'Show dollar values cut to a share of the real amount' },
]

// "A $1,000 ship shows as $100."
export function stealthExample(percent) {
  const shown = Math.round((1000 * percent) / 100)
  return `A $1,000 ship shows as $${shown.toLocaleString('en-US')}.`
}

// The AI providers a player can add a key for. Model names are left out (Gavin's
// call): they go stale, and the AI analysis page fetches the live list.
export const PROVIDERS = [
  { value: 'anthropic', label: 'Claude', company: 'Anthropic' },
  { value: 'openai', label: 'ChatGPT', company: 'OpenAI' },
  { value: 'google', label: 'Gemini', company: 'Google' },
]

export function providerName(value) {
  const p = PROVIDERS.find((x) => x.value === value)
  return p ? p.label : value
}

// "Pacific/Auckland" → "Auckland"; "America/Argentina/Buenos_Aires" →
// "Argentina, Buenos Aires".
function placeName(zone) {
  return zone.split('/').slice(1).join(', ').replace(/_/g, ' ')
}

// Every time zone as Select option groups by region ("Pacific", "Europe"…),
// places A to Z within each. A zone with no region (UTC) goes under "Other".
// The current zone is added if the browser's list doesn't have it, so the
// Select always shows what is saved.
export function zoneGroups(zones, current) {
  const all = current && !zones.includes(current) ? [...zones, current] : zones
  const groups = new Map()
  for (const zone of all) {
    const slash = zone.indexOf('/')
    const region = slash === -1 ? 'Other' : zone.slice(0, slash).replace(/_/g, ' ')
    const label = slash === -1 ? zone : placeName(zone)
    if (!groups.has(region)) groups.set(region, [])
    groups.get(region).push({ value: zone, label })
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === 'Other') - (b === 'Other') || a.localeCompare(b))
    .map(([label, options]) => ({ label, options: options.sort((a, b) => a.label.localeCompare(b.label)) }))
}

// "27 Dec 2026, 12:37 pm" in the given zone. null for a zone Intl can't use.
export function timeIn(zone, now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
    }).formatToParts(now)
    const get = (t) => parts.find((p) => p.type === t)?.value
    return `${get('day')} ${get('month')} ${get('year')}, ${get('hour')}:${get('minute')} ${get('dayPeriod').toLowerCase()}`
  } catch (err) {
    console.warn('Settings: unknown time zone', zone, err)
    return null
  }
}

// "Auckland (Pacific)" for a sentence; the zone itself when it has no region.
export function zoneName(zone) {
  const slash = zone.indexOf('/')
  return slash === -1 ? zone : `${placeName(zone)} (${zone.slice(0, slash).replace(/_/g, ' ')})`
}
