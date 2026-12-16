import Button from './Button'

// A request failed. title says what failed; description can say what to
// check; onRetry runs the request again. Never shows a raw error.
export default function ErrorState({ title, description, onRetry, className = '' }) {
  return (
    <div role="alert" className={`flex flex-col items-center gap-3 rounded-xl border border-line bg-surface-card px-6 py-12 text-center ${className}`}>
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      {description && <p className="max-w-prose text-base text-ink-muted">{description}</p>}
      <Button variant="secondary" onClick={onRetry} className="mt-2">Try again</Button>
    </div>
  )
}
