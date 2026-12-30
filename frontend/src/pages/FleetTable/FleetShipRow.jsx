import { Link, useNavigate } from 'react-router-dom'
import { updateShipVisibility } from '../../hooks/useAPI'
import AccountMarker from '../../components/AccountMarker'
import PrivacyMask from '../../components/PrivacyMask'
import { accountStripeStyle, resolveAccountMarker } from '../../lib/accounts'
import { getRoleGroup } from '../../lib/roleGroups'
import { renderUrl } from '../../lib/renders'
import Button from '../../ui/Button'
import Checkbox from '../../ui/Checkbox'
import Select from '../../ui/Select'
import Stage from '../../ui/Stage'
import { focusRing } from '../../ui/focusRing'
import ShipTags from './ShipTags'
import { cleanPledgeName, insuranceLabel, isMeltable, msrp, shipValue, statusLabel } from './fleetList'

export const VISIBILITY_OPTIONS = [
  { value: 'private', label: 'Private' },
  { value: 'org', label: 'Org' },
  { value: 'officers', label: 'Officers' },
  { value: 'public', label: 'Public' },
]

const capitalise = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)

/** What the row says under the ship's name: whose loaner, bought in game, its name. */
function noteFor(v) {
  if (v.is_derived_loaner) return v.loaner_for ? `Loaner for ${String(v.loaner_for).split(',').join(', ')}` : 'Loaner'
  const parts = []
  if (v.source === 'ingame') parts.push('Bought in game')
  if (v.custom_name) parts.push(`Named ${v.custom_name}`)
  return parts.join('. ') || null
}

/** The value cell, or null when there is no value to show. */
function valueNode(v, isMelt, packSize) {
  if (isMelt && !isMeltable(v)) return <span className="text-ink-muted">Not meltable</span>
  const value = shipValue(v)
  if (!value.display) return null
  return (
    <>
      <PrivacyMask placeholder="$•••" value={value.numeric}>{value.display}</PrivacyMask>
      {packSize > 1 && <span className="text-ink-muted"> for the {packSize}-ship pack</span>}
    </>
  )
}

/**
 * One ship in the Fleet list: its picture, name (the link to its page), the
 * facts in words, then what the player can do with it. Loaners are derived
 * rows (no fleet id), so they have no tags, visibility or ops setting.
 */
export default function FleetShipRow({ v, accounts, inOrgs, isMelt, packSize, onChanged, onFilterTag, onFilterPack, onDeleteIngame, ingameBusy }) {
  const navigate = useNavigate()
  const isLoaner = !!v.is_derived_loaner
  const isIngame = v.source === 'ingame'
  const src = renderUrl(v.render, 512) || v.paint_image_url_medium || v.paint_image_url || v.image_url
  const note = noteFor(v)
  const account = resolveAccountMarker(v.rsi_account_id, accounts)
  const pack = packSize > 1 ? cleanPledgeName(v.pledge_name) : null
  const facts = [
    { label: 'Size', value: capitalise(v.size_label) },
    { label: 'Role', value: getRoleGroup(v.focus, v.classification) },
    { label: isMelt ? 'Melt value' : 'Value', value: valueNode(v, isMelt, packSize) },
    { label: 'Store price', value: msrp(v).display && <PrivacyMask placeholder="$•••" value={msrp(v).numeric}>{msrp(v).display}</PrivacyMask> },
    { label: 'Status', value: statusLabel(v.production_status) },
    { label: 'Insurance', value: insuranceLabel(v) },
    // Every ship shows every fact in the same cell, so the rows line up (the
    // kit's line-up rule); a fact the ship lacks says so.
  ].map((f) => (f.value ? f : { ...f, value: 'Not known' }))

  const loadoutTo = isLoaner
    ? `/loadout/${v.vehicle_slug}?loaner_vehicle_id=${v.vehicle_id}&account=${v.rsi_account_id}`
    : `/loadout/${v.vehicle_slug}?fleet_id=${v.id}`

  async function change(patch) {
    try {
      await updateShipVisibility(v.id, patch)
    } catch (err) {
      console.error('[fleet] saving the ship setting failed', err)
    }
    onChanged()
  }

  return (
    <li className="space-y-4 rounded-2xl border border-line bg-surface-card p-4" style={accountStripeStyle(v.rsi_account_id, accounts)}>
      <div className="flex flex-wrap items-start gap-4">
        {src
          ? <Stage src={src} name={v.vehicle_name} compact className="h-28 w-full shrink-0 rounded-xl p-1 sm:h-20 sm:w-32" imgClassName="drop-shadow-md" />
          : <div aria-hidden="true" className="studio-floor hidden h-20 w-32 shrink-0 rounded-xl sm:block" />}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-wide text-lg font-semibold">
              <Link to={`/ships/${v.vehicle_slug}`} className={`rounded text-ink hover:underline ${focusRing}`}>{v.vehicle_name}</Link>
            </h3>
            <AccountMarker rsiAccountId={v.rsi_account_id} accounts={accounts} variant="cell" />
          </div>
          {v.manufacturer_name && <p className="text-sm text-ink-muted">{v.manufacturer_name}</p>}
          {(note || account) && (
            <p className="text-sm text-ink-muted">{[note, account && `On ${account.name}`].filter(Boolean).join('. ')}</p>
          )}
          {pack && (
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-muted">
              In the {pack} pack
              <Button variant="quiet" onClick={() => onFilterPack(v.pledge_id)} aria-label={`Show the ships in the ${pack} pack`}>Show the pack</Button>
            </p>
          )}
        </div>
        <dl className="grid w-full grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3 lg:w-[34rem] lg:grid-cols-[8rem_10rem_minmax(0,1fr)]">
          {facts.map((f) => (
            <div key={f.label} className="min-w-0">
              <dt className="text-sm text-ink-muted">{f.label}</dt>
              <dd className="text-base text-ink">{f.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3 border-t border-line pt-4">
        {v.production_status === 'flight_ready' && (
          <Button variant="secondary" title="Customize loadout" onClick={() => navigate(loadoutTo)}>Customize loadout</Button>
        )}
        {isIngame && (
          <Button variant="quiet" disabled={ingameBusy} onClick={() => onDeleteIngame(v.id)}>Remove from fleet</Button>
        )}
        {!isLoaner && (
          <>
            <ShipTags fleetId={v.id} shipName={v.vehicle_name} tags={v.tags || []} onUpdated={onChanged} onFilterTag={onFilterTag} />
            <span className="flex-1" />
            <Select
              label="Org visibility"
              value={v.org_visibility || 'private'}
              onChange={(val) => change({ org_visibility: val })}
              options={VISIBILITY_OPTIONS}
            />
            {inOrgs && (
              <Checkbox label="Available for ops" checked={!!v.available_for_ops} onChange={(checked) => change({ available_for_ops: checked })} />
            )}
          </>
        )}
      </div>
    </li>
  )
}
