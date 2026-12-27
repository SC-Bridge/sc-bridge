import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import PageHeader from '../../ui/PageHeader'
import { focusRing } from '../../ui/focusRing'

export const linkClass = `rounded text-ink underline underline-offset-2 hover:no-underline ${focusRing}`
// A link on its own line or ending a footer sentence: a 44 px target.
export const lineLinkClass = `inline-flex min-h-11 items-center ${linkClass}`

// The frame every sign-in page shares (UX plan 55). These pages have no app
// shell, so the SC Bridge name links home. One card, one heading.
export default function AuthLayout({ title, description, children, footer }) {
  useEffect(() => {
    document.title = `${title} · SC Bridge`
  }, [title])

  return (
    <div className="min-h-screen bg-surface-page text-ink">
      <header className="mx-auto w-full max-w-md px-4 pt-6">
        <Link to="/" className={`inline-flex min-h-11 items-center rounded-lg font-wide text-lg text-ink ${focusRing}`}>SC Bridge</Link>
      </header>
      <main className="mx-auto w-full max-w-md px-4 pb-12 pt-4">
        <div className="space-y-6 rounded-2xl border border-line bg-surface-card p-5 sm:p-8">
          <PageHeader title={title} description={description} />
          {children}
        </div>
        {footer && <div className="mt-6 space-y-3 text-center text-base text-ink-muted">{footer}</div>}
      </main>
    </div>
  )
}

// What a request said: an alert when it failed, a status otherwise.
// result is { kind: 'ok' | 'error', text } or null.
export function Notice({ result }) {
  if (!result) return null
  return (
    <p role={result.kind === 'error' ? 'alert' : 'status'} className="rounded-lg border border-line px-3 py-2 text-base text-ink">
      {result.text}
    </p>
  )
}

export const ok = (text) => ({ kind: 'ok', text })
export const failed = (text) => ({ kind: 'error', text })
