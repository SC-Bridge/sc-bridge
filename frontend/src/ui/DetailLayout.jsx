import Stage from './Stage'
import KeyNumbers from './KeyNumbers'
import { focusRing } from './focusRing'

// Every detail page (ship, item, location...): the stage on the left, the
// name, maker, key numbers and further facts on the right. Below md they
// stack with the stage first. The stage is capped at 60 % of the screen
// height so the name and numbers sit above the fold at 1440 x 900.
// onOpen makes the stage a button (openLabel names it) that opens a larger view.
// fit="contain" shows the whole render: item renders are square, so filling
// the width would cut off the top and bottom of a tall one.
// stage={false} leaves the stage out for things that have no render at all
// (a place); the facts then take the full width.
export default function DetailLayout({ src, name, maker, numbers = [], onOpen, openLabel, fit = 'width', stage: showStage = true, children, className = '' }) {
  const stage = showStage && <Stage src={src} name={name} priority fit={fit} className="aspect-[4/3] max-h-[60vh] w-full" />
  return (
    <div className={`grid gap-8 ${showStage ? 'md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:items-start' : ''} ${className}`}>
      {!showStage ? null : onOpen ? (
        <button type="button" aria-label={openLabel} onClick={onOpen} className={`block w-full cursor-zoom-in rounded-2xl ${focusRing}`}>
          {stage}
        </button>
      ) : stage}
      <div className="space-y-6">
        <div className="space-y-2">
          <h1 className="break-words font-wide text-2xl font-semibold text-ink sm:text-3xl">{name}</h1>
          {maker && <p className="text-base text-ink-muted">{maker}</p>}
        </div>
        {numbers.length > 0 && <KeyNumbers items={numbers} size="lg" />}
        {children}
      </div>
    </div>
  )
}
