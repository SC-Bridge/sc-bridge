import { useMemo } from 'react'
import { Plus } from 'lucide-react'
import Toggle from '../../ui/Toggle'
import Disclosure from '../../ui/Disclosure'
import SearchField from '../../ui/SearchField'
import EmptyState from '../../ui/EmptyState'
import { buttonClass } from '../../ui/Button'
import OrderList from './OrderList'
import { shipsToAdd, searchShips, countWord } from './localizationFacts'

function ShipName({ name, label }) {
  return (
    <>
      {name}
      {label && <span className="text-ink-muted"> “{label}”</span>}
    </>
  )
}

// A ship the player can add to the order: the whole row is the button.
function AddRow({ name, label, detail, onAdd }) {
  return (
    <li>
      <button type="button" onClick={onAdd} className={`${buttonClass('quiet')} w-full justify-start text-left`}>
        <Plus aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-muted" />
        <span className="min-w-0 flex-1 break-words text-base font-normal">
          <span className="sr-only">Add </span>
          <ShipName name={name} label={label} />
        </span>
        {detail && <span className="text-sm font-normal text-ink-muted">{detail}</span>}
      </button>
    </li>
  )
}

// The order ships are listed in at the in-game ASOP terminal, with their names.
export default function FleetOrderSection({
  config, orderedShips, allShips, fleet, shipSearch, setShipSearch,
  onToggle, onReorder, onRemove, onAdd, onAddFromFleet, readOnly = false,
}) {
  const fromFleet = useMemo(() => shipsToAdd(fleet, orderedShips), [fleet, orderedShips])
  const found = useMemo(() => searchShips(allShips, shipSearch, orderedShips), [allShips, shipSearch, orderedShips])
  const on = !!config.asopEnabled

  return (
    <section aria-labelledby="loc-fleet" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-prose">
          <h2 id="loc-fleet" className="font-wide text-lg font-semibold text-ink">Ship order at the ASOP terminal</h2>
          <p className="mt-1 text-base text-ink-muted">
            Lists your ships at the terminal in the order you choose, with the names you gave them, as in “01. Anvil Carrack “Jean-Luc””.
          </p>
        </div>
        <Toggle label={on ? 'On' : 'Off'} checked={on} onChange={onToggle} aria-label="Ship order at the ASOP terminal" />
      </div>

      {!on && <p className="text-base text-ink-muted">Switch it on to choose the order.</p>}

      {on && (
        <>
          {readOnly && (
            <p className="text-base text-ink-muted">
              Choose one account to rearrange its order. The download uses this combined order.
            </p>
          )}

          {orderedShips.length > 0 ? (
            <OrderList
              label={readOnly ? 'Combined ship order' : 'Your ship order'}
              items={orderedShips}
              itemKey={(s, i) => `${s.vehicleId}-${i}`}
              itemName={(s) => s.vehicleName}
              renderItem={(s) => <ShipName name={s.vehicleName} label={s.customLabel} />}
              onReorder={onReorder}
              onRemove={onRemove}
              numbered
              readOnly={readOnly}
            />
          ) : (
            <EmptyState
              title="No ships in your order yet"
              description="Add ships from your fleet, or search for ships you bought in game."
            />
          )}

          {!readOnly && fromFleet.length > 0 && (
            <Disclosure
              summary="Add ships from your fleet"
              detail={`${countWord(fromFleet.length, 'ship')} not in your order yet`}
              defaultOpen={orderedShips.length === 0}
            >
              <ul aria-label="Ships from your fleet" className="space-y-1">
                {fromFleet.map((f) => (
                  <AddRow key={f.vehicle_id} name={f.vehicle_name} label={f.custom_name} onAdd={() => onAddFromFleet(f)} />
                ))}
              </ul>
            </Disclosure>
          )}

          {!readOnly && (
            <div className="space-y-2">
              <h3 className="text-base font-semibold text-ink">Add other ships</h3>
              <p className="text-base text-ink-muted">Ships you bought in game, which aren’t in your hangar.</p>
              <SearchField label="Search every ship" value={shipSearch} onChange={setShipSearch} className="max-w-md" />
              {shipSearch.trim().length >= 2 && found.length === 0 && (
                <p className="text-base text-ink-muted">No ship matches “{shipSearch.trim()}”.</p>
              )}
              {found.length > 0 && (
                <ul aria-label="Ships found" className="space-y-1">
                  {found.map((s) => (
                    <AddRow key={s.id} name={s.name} detail={s.manufacturer_name} onAdd={() => onAdd(s)} />
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}
