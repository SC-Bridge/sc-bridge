// Skeleton in the shape of what is loading: list (rows), grid (tiles) or
// detail (stage and facts). The pulse runs only when motion is allowed.

const block = 'rounded-lg bg-surface-raised motion-safe:animate-pulse'

function ListShape() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} data-skeleton className={`h-16 ${block}`} />
      ))}
    </div>
  )
}

function GridShape() {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} data-skeleton className={`aspect-[4/3] ${block}`} />
      ))}
    </div>
  )
}

function DetailShape() {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div data-skeleton className={`aspect-[4/3] ${block}`} />
      <div className="space-y-3">
        <div data-skeleton className={`h-8 w-2/3 ${block}`} />
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} data-skeleton className={`h-6 ${block}`} />
        ))}
      </div>
    </div>
  )
}

const SHAPES = { list: ListShape, grid: GridShape, detail: DetailShape }

export default function LoadingState({ shape = 'list', label = 'Loading', className = '' }) {
  let used = shape
  if (!SHAPES[shape]) {
    console.warn(`LoadingState: unknown shape "${shape}", showing a list`)
    used = 'list'
  }
  const Shape = SHAPES[used]
  return (
    <div role="status" aria-live="polite" data-shape={used} className={className}>
      <span className="sr-only">{label}</span>
      <div aria-hidden="true">
        <Shape />
      </div>
    </div>
  )
}
