// frontend/src/pages/FpsLoadout/LoadoutStats.jsx
//
// The kit's totals: one row per equipped weapon, and the armour's
// resistances combined and per piece. Each table scrolls inside its own box
// on a narrow screen, so the page itself never scrolls sideways.
import MaskIcon from '../../ui/MaskIcon'
import { formatMicroScu } from '../../lib/lootDisplay'

const ICON = (name) => `/inventory-assets/${name}.svg`

const ATTACHMENT = {
  barrel: { label: 'Barrel', icon: 'icon_common_weapon_attachment_barrel' },
  optic: { label: 'Optic', icon: 'icon_common_weapon_attachment_scope' },
  scope: { label: 'Optic', icon: 'icon_common_weapon_attachment_scope' },
  underbarrel: { label: 'Underbarrel', icon: 'icon_common_weapon_attachment_underbarrel' },
}

const EM_DASH = '—'
const fmtNum = (v, d = 0) => (v == null || Number.isNaN(Number(v)) ? EM_DASH : Number(v).toFixed(d))

const RESIST_ROWS = [
  ['physical', 'Physical', 'resist_physical'],
  ['energy', 'Energy', 'resist_energy'],
  ['distortion', 'Distortion', 'resist_distortion'],
  ['thermal', 'Thermal', 'resist_thermal'],
  ['biochem', 'Biochemical', 'resist_biochemical'],
  ['stun', 'Stun', 'resist_stun'],
]
const ARMOUR_COLS = [['helmet', 'Helmet'], ['core', 'Core'], ['arms', 'Arms'], ['legs', 'Legs'], ['undersuit', 'Undersuit']]

const TH = 'whitespace-nowrap border-b border-line px-3 py-2 text-right text-sm font-semibold text-ink-muted'
const TH_FIRST = 'whitespace-nowrap border-b border-line px-3 py-2 text-left text-sm font-semibold text-ink-muted'
const TD = 'whitespace-nowrap border-b border-line px-3 py-2 text-right text-sm tabular-nums text-ink'
const TD_FIRST = 'border-b border-line px-3 py-2 text-left text-sm text-ink'

function AttachmentList({ attachments }) {
  if (!attachments || attachments.length === 0) {
    return <span className="text-ink-muted">{EM_DASH}</span>
  }
  return (
    <span className="inline-flex justify-end gap-1">
      {attachments.map((type, i) => {
        const a = ATTACHMENT[type] || { label: type, icon: ATTACHMENT.barrel.icon }
        return (
          <span key={`${type}-${i}`} data-testid={`attmini-${type}`} className="inline-flex text-accent">
            <MaskIcon src={ICON(a.icon)} label={a.label} className="h-5 w-5" />
          </span>
        )
      })}
    </span>
  )
}

function Block({ id, title, note, children, footer }) {
  return (
    <section aria-labelledby={id} className="min-w-0 rounded-xl border border-line bg-surface-card">
      <div className="border-b border-line px-4 py-3">
        <h3 id={id} className="text-base font-semibold text-ink">{title}</h3>
        <p className="text-sm text-ink-muted">{note}</p>
      </div>
      <div className="overflow-x-auto">{children}</div>
      {footer}
    </section>
  )
}

function WeaponStatsBlock({ weaponStats }) {
  const rows = weaponStats || []
  return (
    <Block id="fps-totals-weapons" title="Weapons" note="Per weapon, with its attachments and crafting quality.">
      <table className="w-full border-collapse" data-testid="weapon-stats-table">
        <thead>
          <tr>
            <th scope="col" className={TH_FIRST}>Weapon</th>
            <th scope="col" className={TH}>Damage</th>
            <th scope="col" className={TH}>Rounds a minute</th>
            <th scope="col" className={TH}>DPS</th>
            <th scope="col" className={TH}>Recoil</th>
            <th scope="col" className={TH}>Attachments</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={6} className={`${TD_FIRST} text-ink-muted`}>No weapons equipped</td>
            </tr>
          ) : (
            rows.map((w, i) => (
              <tr key={`${w.slot_key}-${i}`} data-testid={`weapon-stat-row-${w.slot_key}`}>
                <th scope="row" className={`${TD_FIRST} font-normal`}>
                  <span className="block font-semibold">{w.name}</span>
                  {w.isDesign && <span data-testid="design-tag" className="block text-sm text-ink-muted">Saved build</span>}
                </th>
                <td className={TD}>{fmtNum(w.damage, 1)}</td>
                <td className={TD}>{fmtNum(w.rpm, 0)}</td>
                <td className={`${TD} font-semibold`}>{fmtNum(w.dps, 0)}</td>
                <td className={TD}>{w.recoil != null ? `×${Number(w.recoil).toFixed(2)}` : EM_DASH}</td>
                <td className={TD}><AttachmentList attachments={w.attachments} /></td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </Block>
  )
}

function backpackLine(armourStats, hasAny) {
  const pack = armourStats?.backpack
  if (pack) {
    const carry = formatMicroScu(pack.capacity)
    return carry ? `Backpack: ${pack.name}, ${carry} carry` : `Backpack: ${pack.name}`
  }
  return hasAny ? 'No backpack equipped' : 'No armour equipped'
}

function ArmourStatsBlock({ armourStats }) {
  const pieces = armourStats?.pieces || {}
  const hasAny = Object.keys(pieces).length > 0
  const pct = (v) => (v == null ? EM_DASH : `${Math.round(v * 100)}%`)
  const sum = (key) => {
    const vals = Object.values(pieces).map((p) => p.stats?.[key]).filter((v) => v != null)
    return vals.length ? vals.reduce((a, b) => a + b, 0) : null
  }
  return (
    <Block
      id="fps-totals-armour"
      title="Armour"
      note="Resistances for the whole kit and for each piece."
      footer={<p className="px-4 py-3 text-sm text-ink-muted">{backpackLine(armourStats, hasAny)}</p>}
    >
      <table className="w-full border-collapse" data-testid="armour-stats-table">
        <thead>
          <tr>
            <th scope="col" className={TH_FIRST}>Resistance</th>
            <th scope="col" className={TH}>Total</th>
            {ARMOUR_COLS.map(([, label]) => <th scope="col" key={label} className={TH}>{label}</th>)}
          </tr>
        </thead>
        <tbody>
          {RESIST_ROWS.map(([id, label, key]) => (
            <tr key={id} data-testid={`armour-stat-row-${id}`}>
              <th scope="row" className={`${TD_FIRST} font-normal`}>{label}</th>
              <td className={`${TD} font-semibold ${hasAny ? '' : 'text-ink-muted'}`}>{pct(sum(key))}</td>
              {ARMOUR_COLS.map(([slotKey, colLabel]) => (
                <td key={colLabel} className={`${TD} ${pieces[slotKey] ? '' : 'text-ink-muted'}`}>{pct(pieces[slotKey]?.stats?.[key])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Block>
  )
}

export default function LoadoutStats({ weaponStats, armourStats }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <WeaponStatsBlock weaponStats={weaponStats} />
      <ArmourStatsBlock armourStats={armourStats} />
    </div>
  )
}
