import { Link } from 'react-router-dom'
import { renderUrl } from '../../lib/renders'
import Stage from '../../ui/Stage'
import { focusRing } from '../../ui/focusRing'
import { shipFacts } from './publicFleetFacts'

// One ship in the shared fleet's list: picture, name linked to its page, the
// name its owner gave it, and the facts in words. No prices or values.
// facts: the list's lined-up facts (lineUpNumbers); without them, the ship's own.
export default function PublicShipRow({ ship, facts: given }) {
  const src = renderUrl(ship.render, 512) || ship.paint_image_url_medium || ship.paint_image_url || ship.image_url
  const facts = given ?? shipFacts(ship)
  return (
    <li className="flex flex-wrap items-start gap-4 rounded-2xl border border-line bg-surface-card p-4">
      {src
        ? <Stage src={src} name={ship.vehicle_name} compact className="h-28 w-full shrink-0 rounded-xl p-1 sm:h-20 sm:w-32" imgClassName="drop-shadow-md" />
        : <div aria-hidden="true" className="studio-floor hidden h-20 w-32 shrink-0 rounded-xl sm:block" />}
      <div className="min-w-0 flex-1 basis-48 space-y-1">
        <h3 className="font-wide text-lg font-semibold">
          <Link to={`/ships/${ship.vehicle_slug}`} className={`rounded text-ink hover:underline ${focusRing}`}>{ship.vehicle_name}</Link>
        </h3>
        {ship.manufacturer_name && <p className="text-sm text-ink-muted">{ship.manufacturer_name}</p>}
        {ship.custom_name && <p className="text-sm text-ink-muted">Named {ship.custom_name}</p>}
      </div>
      {facts.length > 0 && (
        <dl className="grid w-full grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3 lg:w-[34rem]">
          {facts.map((f) => (
            <div key={f.label} className="min-w-0">
              <dt className="text-sm text-ink-muted">{f.label}</dt>
              <dd className="break-words text-base text-ink">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  )
}
