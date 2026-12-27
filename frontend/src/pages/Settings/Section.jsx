// One titled panel of /settings.
export default function Section({ id, title, description, children }) {
  return (
    <section aria-labelledby={id} className="space-y-4 rounded-2xl border border-line bg-surface-card p-5">
      <div className="space-y-1">
        <h2 id={id} className="font-wide text-lg font-semibold text-ink">{title}</h2>
        {description && <p className="max-w-prose text-base text-ink-muted">{description}</p>}
      </div>
      {children}
    </section>
  )
}
