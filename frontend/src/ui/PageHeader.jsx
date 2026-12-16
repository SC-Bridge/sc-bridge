// Top of every rebuilt page: the heading, one optional sentence and optional
// actions. No eyebrow label above the heading. Actions sit beside the heading
// from sm up and below it on phones.
export default function PageHeader({ title, description, actions, className = '' }) {
  return (
    <header className={`flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between ${className}`}>
      <div className="space-y-2">
        <h1 className="font-wide text-2xl font-semibold text-ink">{title}</h1>
        {description && <p className="max-w-prose text-base text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </header>
  )
}
