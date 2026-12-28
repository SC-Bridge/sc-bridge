import { useState } from 'react'
import Section from '../Settings/Section'
import Select from '../../ui/Select'
import Button from '../../ui/Button'
import { Message } from '../Account/accountParts'
import { useSession } from '../../lib/auth-client'
import ConfirmAction from './ConfirmAction'

// Aligned with the real `cachedJson()` call sites in src/routes/* (verified
// 2026-05-18 — prior labels like `gd:vehicles`, `gd:loot`, `gd:factions`,
// `gd:contracts` matched ZERO actual keys, silently no-op'd on purge).
//
// The whole cache is the last entry, so the default (the first) is the safer
// "All game data": with the whole cache first, one slip emptied every key.
const CACHE_PREFIXES = [
  { value: 'gd:',            label: 'All game data' },
  // Parts of the game data (gd:*)
  { value: 'gd:npc-loadout', label: 'NPC loadouts' },
  { value: 'gd:shops',       label: 'Shops and stock' },
  { value: 'gd:missions',    label: 'Missions and mission givers' },
  { value: 'gd:mission-giver',label: 'Mission givers' },
  { value: 'gd:faction',     label: 'Factions' },
  { value: 'gd:poi',         label: 'Locations' },
  { value: 'gd:weapon-racks',label: 'Weapon racks' },
  { value: 'gd:suit-lockers',label: 'Suit lockers' },
  { value: 'gd:crafting',    label: 'Crafting' },
  { value: 'gd:trade',       label: 'Trade commodities' },
  { value: 'gd:mining',      label: 'Mining' },
  { value: 'gd:law',         label: 'Law' },
  { value: 'gd:careers',     label: 'Careers' },
  { value: 'gd:reputation',  label: 'Reputation' },
  { value: 'gd:fps-gear',    label: 'FPS gear' },
  // Other prefixes
  { value: 'ships:',         label: 'Ships (list and detail)' },
  { value: 'paints:',        label: 'Paints' },
  { value: 'loadout:',       label: 'Loadouts (components and modules)' },
  { value: 'loot:',          label: 'Loot (items, sets, places)' },
  { value: 'contracts:',     label: 'Contracts (Wikelo, GFS, Ruto)' },
  { value: 'components:',    label: 'Components' },
  { value: 'renders:',       label: 'Renders (large views)' },
  { value: 'patches:',       label: 'Patches' },
  { value: 'localization:',  label: 'Localization' },
  { value: 'public-fleet:',  label: 'Shared fleet pages' },
  { value: '',               label: 'The whole cache' },
]

// Each batch deletes up to ~900 keys; this caps a runaway loop, not a real purge.
const MAX_PURGE_BATCHES = 200

// "Purge failed: HTTP 403 Forbidden — <server error>" so the cause is visible
// instead of a bare "Purge failed".
async function describeFailure(res) {
  let reason = ''
  try {
    const data = await res.json()
    if (data?.error) reason = ` — ${data.error}`
  } catch {
    // Non-JSON body (e.g. a plain-text 411/413): the status is all we have.
  }
  return `Purge failed: HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ''}${reason}`
}

// A label inside a sentence: 'All game data' reads 'all game data'; 'NPC loadouts' stays.
const inSentence = (label) => (/^[A-Z][a-z]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label)

const OPTIONS = CACHE_PREFIXES.map((p) => ({ value: p.value, label: p.value ? `${p.label} (${p.value}*)` : p.label }))

function CachePurgePanel() {
  // The first entry, "All Game Data", is the default; the whole cache is the
  // last entry. Every purge asks first.
  const [prefix, setPrefix] = useState(CACHE_PREFIXES[0].value)
  const [purging, setPurging] = useState(false)
  const [result, setResult] = useState(null)
  const [confirming, setConfirming] = useState(false)
  const [progress, setProgress] = useState(0)

  const selectedLabel = CACHE_PREFIXES.find((p) => p.value === prefix)?.label || prefix
  const isAllCache = prefix === ''

  const doPurge = async () => {
    setConfirming(false)
    setPurging(true)
    setResult(null)
    let deleted = 0
    try {
      // A Worker request can only spend ~1,000 KV operations, so the API
      // purges a large prefix in batches: repeat with the returned cursor
      // until it reports complete.
      let cursor = null
      for (let batch = 0; batch < MAX_PURGE_BATCHES; batch++) {
        const body = { ...(prefix ? { prefix } : {}), ...(cursor ? { cursor } : {}) }
        const res = await fetch('/api/admin/cache/purge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(body),
        })
        if (!res.ok) throw new Error(await describeFailure(res))
        const data = await res.json()
        deleted += data.deleted
        setProgress(deleted)
        if (data.complete !== false || !data.cursor) {
          setResult({ kind: 'ok', text: `Purged ${deleted} key${deleted !== 1 ? 's' : ''}` })
          return
        }
        cursor = data.cursor
      }
      throw new Error(`Purge stopped after ${MAX_PURGE_BATCHES} batches; more keys remain`)
    } catch (err) {
      const partial = deleted > 0 ? ` (${deleted} key${deleted !== 1 ? 's' : ''} deleted before the failure)` : ''
      setResult({ kind: 'error', text: `${err.message}${partial}` })
    } finally {
      setPurging(false)
      setProgress(0)
    }
  }

  return (
    <Section
      id="admin-cache"
      title="Cache"
      description="Public game data answers are kept for a day. Purge a part when its data changed, so the next request reads the database and keeps a fresh answer."
    >
      <div className="flex flex-wrap items-end gap-3">
        <Select label="What to purge" value={prefix} onChange={setPrefix} options={OPTIONS} className="min-w-0 flex-1 sm:max-w-md" />
        <Button variant="secondary" disabled={purging} onClick={() => setConfirming(true)}>
          {purging ? `Purging… ${progress || ''}`.trim() : 'Purge'}
        </Button>
      </div>
      <Message result={result} />
      <ConfirmAction
        open={confirming}
        onOpenChange={setConfirming}
        title={isAllCache ? 'Purge the whole cache?' : `Purge ${inSentence(selectedLabel)}?`}
        confirmLabel={isAllCache ? 'Purge all cache' : 'Purge'}
        onConfirm={doPurge}
      >
        <p>
          {isAllCache
            ? 'Every cached answer on the site is deleted. The next request to each page reads the database and keeps a fresh answer.'
            : <>Every cached answer whose key starts <span data-code className="font-mono text-ink">{prefix}</span> is deleted. The next request for it reads the database.</>}
        </p>
      </ConfirmAction>
    </Section>
  )
}

export default function AdminCache() {
  // POST /api/admin/cache/purge is gated to super_admin (requireRole on
  // /api/admin/*), but the Admin pages are open to role `admin` too. Don't
  // offer a control that can only fail.
  const { data: session } = useSession()
  const role = session?.user?.role
  if (role !== 'super_admin') {
    return (
      <Section id="admin-cache" title="Cache">
        <p className="max-w-prose text-base text-ink-muted">
          Purging the cache requires the super_admin role. You are signed in as{' '}
          <span data-code className="font-mono text-ink">{role || 'unknown'}</span>.
        </p>
      </Section>
    )
  }
  return <CachePurgePanel />
}
