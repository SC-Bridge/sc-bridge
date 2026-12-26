import { getRoleGroup } from '../../lib/roleGroups'
import { insuranceLabel, lineup, statusLabel } from '../FleetTable/fleetList'

// Pure rules for the shared fleet page (/u/:handle/fleet).

const capitalise = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)

// Ships the page can show. A row with no ship name or page is left out and logged.
export function usableShips(ships) {
  return (ships || []).filter((s) => {
    if (s?.vehicle_name && s.vehicle_slug) return true
    console.warn('Shared fleet: ship with no name or page, left out', s)
    return false
  })
}

// The view: ?view=lineup or list in the address, else the line-up when any
// ship can be drawn to scale, else the list.
export function readView(params, ships) {
  const asked = params.get('view')
  if (asked === 'lineup' || asked === 'list') return asked
  return lineup(ships).drawn.length > 0 ? 'lineup' : 'list'
}

// "32 ships" / "1 ship".
export function shipCount(n) {
  return `${n.toLocaleString('en-GB')} ${n === 1 ? 'ship' : 'ships'}`
}

// The facts under a ship in the list, each with a value; empty ones are left out.
export function shipFacts(s) {
  return [
    { label: 'Size', value: capitalise(s.size_label) },
    { label: 'Role', value: s.focus || s.classification ? getRoleGroup(s.focus, s.classification) : null },
    { label: 'Status', value: statusLabel(s.production_status) },
    { label: 'Insurance', value: insuranceLabel(s) },
    { label: 'Paint', value: s.paint_name },
  ].filter((f) => f.value)
}
