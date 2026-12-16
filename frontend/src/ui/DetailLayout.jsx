import Stage from './Stage'
import KeyNumbers from './KeyNumbers'

// Every detail page (ship, item, location...): the stage on the left, the
// name, maker, key numbers and further facts on the right. Below md they
// stack with the stage first. The stage is capped at 60 % of the screen
// height so the name and numbers sit above the fold at 1440 x 900.
export default function DetailLayout({ src, name, maker, numbers = [], children, className = '' }) {
  return (
    <div className={`grid gap-8 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:items-start ${className}`}>
      <Stage src={src} name={name} priority className="aspect-[4/3] max-h-[60vh] w-full" />
      <div className="space-y-6">
        <div className="space-y-2">
          <h1 className="font-wide text-3xl font-semibold text-ink">{name}</h1>
          {maker && <p className="text-base text-ink-muted">{maker}</p>}
        </div>
        {numbers.length > 0 && <KeyNumbers items={numbers} size="lg" />}
        {children}
      </div>
    </div>
  )
}
