import { Link } from 'react-router-dom'
import { renderUrl } from '../../lib/renders'
import { focusRing } from '../../ui/focusRing'
import { lineup } from './fleetList'

// A ship narrower than this share of the biggest is too small for its name to
// fit under it; it is named in the key below the line-up instead.
// A caption fits under a ship this wide on a desktop; on a phone only under
// one at least half the row. Every ship is named in the list below anyway.
const LABEL_SHARE = 0.14
const PHONE_LABEL_SHARE = 0.5

/**
 * The fleet side by side at true relative size (UX overhaul plan 41): one
 * scale for every ship, biggest first, wrapping onto new rows so the small
 * ones are not lost next to the big ones. Each picture's width is its share
 * of the biggest ship's, and its height follows from the render's own shape.
 * Every picture links to its ship; ships with no side view are named instead.
 */
export default function FleetLineup({ ships, label = 'Your fleet to scale' }) {
  const { drawn, missing } = lineup(ships)
  return (
    <div className="space-y-6">
      {drawn.length > 0 && (
        <div role="group" aria-label={label} className="flex flex-wrap items-end gap-x-1 gap-y-8 rounded-2xl border border-line bg-surface-card p-4 sm:p-6">
          {drawn.map((s) => (
            <div
              key={s.key}
              data-testid="lineup-ship"
              className="flex min-w-0 flex-col items-center"
              style={{ width: `max(4px, calc(${(s.share * 100).toFixed(3)}% - 0.25rem))` }}
            >
              <Link to={`/ships/${s.slug}`} title={`${s.name}, ${s.lengthText}`} className={`block w-full rounded ${focusRing}`}>
                <img
                  // Only 2048 is the true side view: a side render's 512 is a square, angled thumbnail.
                  src={renderUrl(s.render, 2048)}
                  alt={s.name}
                  width={s.render.width}
                  height={s.render.height}
                  loading="lazy"
                  className="h-auto w-full"
                />
              </Link>
              {s.share >= LABEL_SHARE && (
                <p className={`mt-2 max-w-full text-balance break-words text-center text-sm text-ink ${s.share < PHONE_LABEL_SHARE ? 'hidden sm:block' : ''}`}>
                  {s.name} <span className="text-ink-muted">{s.lengthText}</span>
                </p>
              )}
            </div>
          ))}
        </div>
      )}
      {drawn.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-base font-semibold text-ink">Every ship in the line-up, biggest first</h2>
          <ul aria-label="Every ship in the line-up" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {drawn.map((s) => (
              <li key={s.key}>
                <Link to={`/ships/${s.slug}`} className={`rounded text-ink hover:underline ${focusRing}`}>{s.name}</Link>
                <span className="text-ink-muted"> {s.lengthText}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {missing.length > 0 && (
        <p className="text-sm text-ink-muted">No side view yet for {missing.join(', ')}.</p>
      )}
    </div>
  )
}
