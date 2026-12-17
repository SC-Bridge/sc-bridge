import { useState, useEffect, useMemo, useCallback } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useShip, useLoadoutComponents, useShipModules, useOwnedModules, useFleetLoadout, useLoadoutCart, useFleet, useStatus, useRsiAccounts, saveFleetLoadout, resetFleetLoadout, addToLoadoutCart, useLoanerLoadout, saveLoanerLoadout, resetLoanerLoadout, useModuleSelections, saveModuleSelections, resetModuleSelection, useGadgetSelections, saveGadgetSelections, resetGadgetSelection } from '../../hooks/useAPI'
import AccountMarker from '../../components/AccountMarker'
import { CargoInline } from '../../components/ModularCargo'
import { visibleModules, visibleSelections } from '../../lib/moduleVisibility'
import { hullTotal } from '../../lib/hullHp'
import Breadcrumb from '../../ui/Breadcrumb'
import Button from '../../ui/Button'
import LinkButton from '../../ui/LinkButton'
import Stage from '../../ui/Stage'
import KeyNumbers from '../../ui/KeyNumbers'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import ComponentPicker from './ComponentPicker'
import CartPanel from './CartPanel'
import PowerPips from './PowerPips'
import ModulesSection from './ModulesSection'
import GadgetSlots from './GadgetSlots'
import PaintsSection from './PaintsSection'
import LocationPlanner from './LocationPlanner'
import SlotGroup from './SlotGroup'
import LoadoutTotals from './LoadoutTotals'
import { groupSlots, applyOverrides, loadoutTotals } from './slotGroups'
import { aggregateCombatStats, renderFields } from './loadoutHelpers'

// Ship loadout (UX overhaul plan 17a rebuilt the view: the frame, the totals
// and the slots). The power pips, paints, Location Planner and cart are plan
// 17b; the part pickers are plan 18.

const ISSUE_URL = 'https://github.com/SC-Bridge/sc-bridge/issues/new?template=01-bug-report.yml'

// Weapons, turrets and racks on the left; systems on the right.
const WEAPON_GROUPS = new Set(['Weapons', 'Turrets', 'Missiles', 'Torpedoes', 'Point Defense'])

const whole = (v) => Math.round(v).toLocaleString()

function makerLine(ship) {
  if (!ship) return null
  const crew = ship.crew_min != null ? `Crew ${ship.crew_min}${ship.crew_max > ship.crew_min ? `–${ship.crew_max}` : ''}` : null
  return [ship.manufacturer_name, ship.focus, ship.size_label, crew].filter(Boolean).join(', ') || null
}

export default function Loadout() {
  const { slug } = useParams()
  const [searchParams] = useSearchParams()
  const fleetId = searchParams.get('fleet_id') ? parseInt(searchParams.get('fleet_id'), 10) : null
  // Loaners are derived (no fleet id) — they persist by their vehicle id instead.
  const loanerVehicleId = searchParams.get('loaner_vehicle_id') ? parseInt(searchParams.get('loaner_vehicle_id'), 10) : null
  // Which RSI account a loaner's settings belong to (FleetTable passes it).
  const loanerAccountId = searchParams.get('account') ? parseInt(searchParams.get('account'), 10) : null
  const canPersist = !!(fleetId || loanerVehicleId)

  const { data: ship } = useShip(slug)
  const { data: stockComponents, loading: stockLoading, error: stockError, refetch: refetchStock } = useLoadoutComponents(slug)
  const { data: modules } = useShipModules(slug)
  const { data: fleetLoadout, refetch: refetchFleetLoadout } = useFleetLoadout(fleetId)
  const { data: loanerLoadout, refetch: refetchLoanerLoadout } = useLoanerLoadout(loanerVehicleId, loanerAccountId)

  // Module selections persist against the same owner (fleet entry or loaner vehicle).
  const moduleOwnerKind = loanerVehicleId ? 'loaner' : 'fleet'
  const moduleOwnerId = loanerVehicleId || fleetId
  // A fleet ship's account is read from its row server-side; only loaners pass one.
  const selectionAccountId = loanerVehicleId ? loanerAccountId : null
  const { data: moduleSelData, refetch: refetchModuleSel } = useModuleSelections(moduleOwnerKind, moduleOwnerId, selectionAccountId)
  const { data: gadgetSelData, refetch: refetchGadgetSel } = useGadgetSelections(moduleOwnerKind, moduleOwnerId, selectionAccountId)
  const { data: fleetEntries, refetch: refetchFleet } = useFleet()
  const { data: appStatus } = useStatus()
  const { data: rsiAccountsData } = useRsiAccounts({ skip: !appStatus?.features?.multiAccount })
  const { data: cartData, loading: cartLoading, refetch: refetchCart } = useLoadoutCart()

  // Resolve this fleet entry's currently-equipped paint (if any). Drives the
  // PaintsSection highlight + the parent-page image swap (PR4).
  const fleetEntry = useMemo(
    () => (fleetEntries || []).find(e => e.id === fleetId) || null,
    [fleetEntries, fleetId],
  )
  const equippedPaintId = fleetEntry?.equipped_paint_id ?? null
  // Owned modules count only the account the ship (or loaner) belongs to.
  const { data: ownedModules } = useOwnedModules(slug, loanerVehicleId ? loanerAccountId : fleetEntry?.rsi_account_id)

  const [overrides, setOverrides] = useState({})
  const [pickerPortId, setPickerPortId] = useState(null)
  const [pickerPortType, setPickerPortType] = useState(null)
  const [collapsed, setCollapsed] = useState({})
  const [showCart, setShowCart] = useState(false)

  useEffect(() => {
    const src = loanerVehicleId ? loanerLoadout : fleetLoadout
    if (src?.overrides) {
      const map = {}
      for (const o of src.overrides) map[o.port_id] = o
      setOverrides(map)
    }
  }, [fleetLoadout, loanerLoadout, loanerVehicleId])

  const grouped = useMemo(() => groupSlots(stockComponents), [stockComponents])

  // The loadout with the player's parts in place: the power pips, totals and
  // Location Planner (#94) all read it.
  const effectiveComponents = useMemo(() => applyOverrides(stockComponents, overrides), [stockComponents, overrides])
  const combat = useMemo(() => (stockComponents ? aggregateCombatStats(effectiveComponents) : null), [stockComponents, effectiveComponents])

  // Auto-collapse Point Defense section when >6 items
  useEffect(() => {
    const pdcGroup = grouped.find(g => g.label === 'Point Defense')
    if (pdcGroup && pdcGroup.items.length > 6) {
      setCollapsed(prev => ({ ...prev, 'Point Defense': prev['Point Defense'] ?? true }))
    }
  }, [grouped])

  // Split groups into left (weapons/turrets/missiles/pdc) and right (systems)
  const leftGroups = grouped.filter(g => WEAPON_GROUPS.has(g.label))
  const rightGroups = grouped.filter(g => !WEAPON_GROUPS.has(g.label) && g.label !== 'Modules')

  const handleSelectComponent = useCallback(async (portId, component) => {
    const stockComp = stockComponents?.find(c => c.port_id === portId)
    const isResetToStock = stockComp && component.uuid === stockComp.component_uuid
    if (isResetToStock) {
      setOverrides(prev => { const next = { ...prev }; delete next[portId]; return next })
    } else {
      setOverrides(prev => ({
        ...prev,
        [portId]: {
          port_id: portId, component_id: component.id,
          child_name: component.name, component_name: component.name,
          component_uuid: component.uuid,
          ...renderFields(component),
          shops: component.shops, // keep accurate buy locations for the Location Planner (#94)
          type: component.type, size: component.size, grade: component.grade,
          manufacturer_name: component.manufacturer_name,
          power_output: component.power_output, cooling_rate: component.cooling_rate,
          shield_hp: component.shield_hp, shield_regen: component.shield_regen,
          dps: component.dps, damage_per_shot: component.damage_per_shot,
          damage_type: component.damage_type,
          damage_physical: component.damage_physical, damage_energy: component.damage_energy,
          damage_distortion: component.damage_distortion, damage_thermal: component.damage_thermal,
          rounds_per_minute: component.rounds_per_minute,
          quantum_speed: component.quantum_speed, quantum_range: component.quantum_range,
          fuel_rate: component.fuel_rate, spool_time: component.spool_time,
          radar_range: component.radar_range, power_draw: component.power_draw, power_draw_min: component.power_draw_min,
          thermal_output: component.thermal_output,
          resist_physical: component.resist_physical, resist_energy: component.resist_energy,
          resist_distortion: component.resist_distortion,
        },
      }))
    }
    setPickerPortId(null)
  }, [stockComponents])

  const handleSave = useCallback(async () => {
    if (!canPersist) return
    const overrideList = Object.entries(overrides).map(([portId, data]) => ({
      port_id: parseInt(portId, 10), component_id: data.component_id,
    }))
    if (loanerVehicleId) {
      await saveLoanerLoadout(loanerVehicleId, overrideList, loanerAccountId)
      refetchLoanerLoadout()
    } else {
      await saveFleetLoadout(fleetId, overrideList)
      refetchFleetLoadout()
    }
  }, [canPersist, fleetId, loanerVehicleId, loanerAccountId, overrides, refetchFleetLoadout, refetchLoanerLoadout])

  const handleResetAll = useCallback(async () => {
    setOverrides({})
    if (loanerVehicleId) { await resetLoanerLoadout(loanerVehicleId, loanerAccountId); refetchLoanerLoadout() }
    else if (fleetId) { await resetFleetLoadout(fleetId); refetchFleetLoadout() }
  }, [fleetId, loanerVehicleId, loanerAccountId, refetchFleetLoadout, refetchLoanerLoadout])

  // Module slot selections (port_name → chosen module uuid). A saved choice that
  // points at a module the section does not list is dropped, so the header cargo
  // and the Modules section agree on what is installed (the default).
  const moduleSelections = useMemo(() => {
    const map = {}
    for (const s of moduleSelData?.selections || []) map[s.port_name] = s.module_uuid
    return visibleSelections(modules, map)
  }, [moduleSelData, modules])

  const handleSelectModule = useCallback(async (portName, module) => {
    if (!canPersist) return
    // Choosing the default clears the override (back to stock); else save the choice.
    if (module.is_default) {
      await resetModuleSelection(moduleOwnerKind, moduleOwnerId, portName, selectionAccountId)
    } else {
      await saveModuleSelections(moduleOwnerKind, moduleOwnerId, [{ port_name: portName, module_uuid: module.uuid }], selectionAccountId)
    }
    refetchModuleSel()
  }, [canPersist, moduleOwnerKind, moduleOwnerId, selectionAccountId, refetchModuleSel])

  // Gadget slot selections (composite slot key '<headPortName>#<slotIndex>' → uuid).
  const gadgetSelections = useMemo(() => {
    const map = {}
    for (const s of gadgetSelData?.selections || []) map[s.port_name] = s.module_uuid
    return map
  }, [gadgetSelData])

  const handleSelectGadget = useCallback(async (slotKey, gadget, kind) => {
    if (!canPersist) return
    if (!gadget) {
      await resetGadgetSelection(moduleOwnerKind, moduleOwnerId, slotKey, selectionAccountId)
    } else {
      await saveGadgetSelections(moduleOwnerKind, moduleOwnerId, [{ port_name: slotKey, module_uuid: gadget.uuid, module_kind: kind }], selectionAccountId)
    }
    refetchGadgetSel()
  }, [canPersist, moduleOwnerKind, moduleOwnerId, selectionAccountId, refetchGadgetSel])

  // Render gadget consumable slots inline under a mining laser / salvage head.
  // Returns null for any other component. The equipped head's uuid keys the slots.
  const renderGadgets = useCallback((item) => {
    const type = item?.component_type || item?.type
    if (type !== 'WeaponMining' && type !== 'SalvageHead') return null
    if (!item.component_uuid) return null
    return (
      <GadgetSlots
        headUuid={item.component_uuid}
        portName={item.port_name}
        selections={canPersist ? gadgetSelections : undefined}
        onSelect={canPersist ? handleSelectGadget : undefined}
      />
    )
  }, [canPersist, gadgetSelections, handleSelectGadget])

  const handleAddNonStockToCart = useCallback(async () => {
    const items = Object.values(overrides).map(o => ({ component_id: o.component_id, source_fleet_id: fleetId || undefined }))
    if (items.length === 0) return
    await addToLoadoutCart(items)
    refetchCart()
    setShowCart(true)
  }, [overrides, fleetId, refetchCart])

  const overrideCount = Object.keys(overrides).length
  const cartCount = cartData?.items?.length || 0

  const hasComponents = stockComponents?.length > 0
  const shipName = ship?.name || slug
  const paintImage = fleetEntry?.paint_image_url_large || fleetEntry?.paint_image_url_medium || fleetEntry?.paint_image_url
  const shipImage = ship?.image_url_large || ship?.image_url_medium || ship?.image_url
  const totalsNow = loadoutTotals(effectiveComponents)
  const hull = hullTotal(ship)
  const headline = hasComponents ? [
    { label: 'DPS', value: whole(totalsNow.dps) },
    { label: 'Alpha', value: whole(totalsNow.alpha) },
    totalsNow.shieldHp > 0 ? { label: 'Shield HP', value: whole(totalsNow.shieldHp) } : null,
    hull > 0 ? { label: 'Hull HP', value: whole(hull) } : null,
  ].filter(Boolean) : []
  const groupProps = {
    overrides,
    onResetCategory: (portIds) => setOverrides(prev => { const next = { ...prev }; portIds.forEach(id => delete next[id]); return next }),
    onResetComponent: (portId) => setOverrides(prev => { const next = { ...prev }; delete next[portId]; return next }),
    onOpenPicker: (portId, portType) => { setPickerPortId(portId); setPickerPortType(portType) },
    onAddToCart: async (comp) => { await addToLoadoutCart([{ component_id: comp.component_id || comp.id }]); refetchCart() },
    renderGadgets,
  }
  const renderGroup = (group) => (
    <SlotGroup
      key={group.label}
      group={group}
      collapsed={Boolean(collapsed[group.label])}
      onToggle={() => setCollapsed(prev => ({ ...prev, [group.label]: !prev[group.label] }))}
      isWeaponSection={WEAPON_GROUPS.has(group.label)}
      {...groupProps}
    />
  )

  let body
  if (stockLoading) {
    body = <LoadingState shape="detail" label="Loading loadout" />
  } else if (stockError) {
    body = <ErrorState title="Couldn't load this loadout" description="The ship's slots didn't load. Try again in a moment." onRetry={refetchStock} />
  } else if (!hasComponents) {
    body = (
      <EmptyState
        title="No loadout data yet"
        description={`The game files don't list this ship's slots yet${ship?.classification ? `. It's listed as ${ship.classification}.` : '.'}`}
        action={<LinkButton to={`/ships/${slug}`}>Back to ship details</LinkButton>}
      />
    )
  } else {
    body = (
      <>
        <LoadoutTotals components={stockComponents} overrides={overrides} ship={ship} />
        <PowerPips components={stockComponents} ship={ship} combat={combat} />
        <section aria-label="Slots" className="space-y-4">
          <h2 className="font-wide text-xl font-semibold text-ink">Slots</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-4">{leftGroups.map(renderGroup)}</div>
            <div className="space-y-4">{rightGroups.map(renderGroup)}</div>
          </div>
        </section>
        {visibleModules(modules).length > 0 && (
          <ModulesSection
            modules={modules}
            ownedTitles={ownedModules}
            selections={canPersist ? moduleSelections : undefined}
            onSelect={canPersist ? handleSelectModule : undefined}
          />
        )}
        {fleetId && (
          <PaintsSection
            shipSlug={slug}
            fleetId={fleetId}
            equippedPaintId={equippedPaintId}
            rsiAccountId={fleetEntry?.rsi_account_id ?? null}
            shipImage={fleetEntry?.image_url}
            onEquipped={refetchFleet}
          />
        )}
        <LocationPlanner components={effectiveComponents} />
      </>
    )
  }

  return (
    <div className="space-y-8">
      <Breadcrumb items={[{ label: 'Ships', to: '/ships' }, { label: shipName, to: `/ships/${slug}` }, { label: 'Loadout' }]} />
      <div className="grid gap-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-start">
        <Stage src={paintImage || shipImage} name={shipName} priority fit="width" className="aspect-[16/9] w-full" />
        <div className="space-y-5">
          <div className="space-y-2">
            <h1 className="font-wide text-3xl font-semibold text-ink">{shipName}</h1>
            {makerLine(ship) && <p className="text-base text-ink-muted">{makerLine(ship)}</p>}
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-muted">
              {fleetId && <span>Fleet ship</span>}
              {fleetEntry && <AccountMarker rsiAccountId={fleetEntry.rsi_account_id} accounts={rsiAccountsData?.accounts} variant="cell" />}
              {loanerVehicleId && <span>Loaner</span>}
              {ship && hasComponents && <CargoInline hull={ship.cargo} modules={modules} selections={canPersist ? moduleSelections : undefined} />}
              {overrideCount > 0 && <span className="text-ink">{overrideCount === 1 ? '1 part changed' : `${overrideCount} parts changed`}</span>}
            </p>
          </div>
          {headline.length > 0 && <KeyNumbers items={headline} size="lg" />}
          <div className="flex flex-wrap items-center gap-3">
            {hasComponents && canPersist && overrideCount > 0 && <Button onClick={handleSave}>Save loadout</Button>}
            {hasComponents && overrideCount > 0 && (
              <>
                <Button variant="secondary" onClick={handleAddNonStockToCart}>Add changes to cart</Button>
                <Button variant="secondary" onClick={handleResetAll}>Put back all parts</Button>
              </>
            )}
            {hasComponents && (
              <Button variant="secondary" onClick={() => setShowCart(!showCart)} aria-expanded={showCart}>
                {cartCount > 0 ? `Cart (${cartCount})` : 'Cart'}
              </Button>
            )}
            <LinkButton to={`/ships/${slug}`} variant="quiet">Ship details</LinkButton>
          </div>
        </div>
      </div>
      <p className="max-w-prose text-sm text-ink-muted">
        The loadout builder and Location Planner are still being tested, so some figures may be missing or off.{' '}
        <a href={ISSUE_URL} target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-2">
          Report a problem<span className="sr-only"> (opens in a new tab)</span>
        </a>
      </p>
      {body}

      {pickerPortId && (
        <ComponentPicker
          slug={slug} portId={pickerPortId} portType={pickerPortType}
          currentOverride={overrides[pickerPortId]}
          onSelect={(comp) => handleSelectComponent(pickerPortId, comp)}
          onAddToCart={async (comp) => {
            await addToLoadoutCart([{ component_id: comp.id, source_fleet_id: fleetId || undefined }])
            refetchCart()
          }}
          onClose={() => setPickerPortId(null)}
        />
      )}
      {showCart && (
        <CartPanel cartData={cartData} cartLoading={cartLoading} refetchCart={refetchCart} onClose={() => setShowCart(false)} />
      )}
    </div>
  )
}
