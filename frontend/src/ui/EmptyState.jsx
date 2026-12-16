// Nothing to show. title says what is empty; description says why or how to
// fill it; action is the one next step (a kit Button or a link).
export default function EmptyState({ title, description, action, className = '' }) {
  return (
    <div className={`flex flex-col items-center gap-3 rounded-xl border border-line bg-surface-card px-6 py-12 text-center ${className}`}>
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      {description && <p className="max-w-prose text-base text-ink-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
