import { useEffect } from 'react'
import PageHeader from '../../ui/PageHeader'
import { focusRing } from '../../ui/focusRing'

// The footer's long pages (UX overhaul plan 56): About, Changelog, Privacy,
// Terms and Code signing. Running text is 16 px in a column under 80
// characters. MEASURE is 55ch: a ch is the width of a zero, wider than the
// body font's average letter, so lines hold about 75 characters (max-w-prose,
// 65ch, held about 89). In ch it follows the font the player picks.

export const MEASURE = 'max-w-[55ch]'

export const docLink = `rounded text-ink underline underline-offset-4 hover:text-accent ${focusRing}`

export function useDocTitle(title) {
  useEffect(() => {
    const before = document.title
    document.title = `${title} · SC Bridge`
    return () => { document.title = before }
  }, [title])
}

export default function SiteDoc({ title, description, children, after }) {
  useDocTitle(title)
  return (
    <div className="space-y-10">
      <PageHeader title={title} description={description} />
      <div className={`${MEASURE} space-y-10 text-base text-ink`}>{children}</div>
      {after}
    </div>
  )
}

export function DocSection({ title, children }) {
  return (
    <section className="space-y-3">
      <h2 className="font-wide text-xl font-semibold text-ink">{title}</h2>
      {children}
    </section>
  )
}

// A list of terms, each with its explanation ("Sessions — expire after 7 days").
// An item is [term, text] or [term, text, note]; the note follows the term
// ("Cloudflare (hosting) — …").
export function TermList({ items }) {
  return (
    <ul className="list-disc space-y-2 pl-5 marker:text-ink-muted">
      {items.map(([term, text, note]) => (
        <li key={term}><strong className="font-semibold">{term}</strong>{note && ` ${note}`} — {text}</li>
      ))}
    </ul>
  )
}

// Steps in order.
export function StepList({ steps }) {
  return (
    <ol className="list-decimal space-y-2 pl-5 marker:text-ink-muted">
      {steps.map((s, i) => <li key={i}>{s}</li>)}
    </ol>
  )
}

export function Trademark() {
  return (
    <p className="border-t border-line pt-6 text-base text-ink-muted">
      Star Citizen is a registered trademark of Cloud Imperium Games Corporation. SC Bridge is not affiliated with, endorsed, or sponsored by Cloud Imperium Games.
    </p>
  )
}

export function SupportEmail() {
  return <a href="mailto:support@scbridge.app" className={docLink}>support@scbridge.app</a>
}
