import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { focusRing } from '../ui/focusRing'

const LINKS = [
  ['About', '/about'],
  ['Changelog', '/changelog'],
  ['Privacy', '/privacy'],
  ['Terms', '/terms'],
  ['Code signing', '/code-signing'],
]

const linkClass = `rounded hover:text-ink ${focusRing}`

// Site footer (navigation.md): About, Changelog, Privacy, Terms, Code signing,
// plus the support link and the community fan-kit badge from the old sidebar.
export default function Footer() {
  return (
    <footer className="border-t border-line bg-surface-page">
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-ink-muted md:px-6">
        <nav aria-label="Site">
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {LINKS.map(([label, to]) => (
              <li key={to}><Link to={to} className={linkClass}>{label}</Link></li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-5">
          <a href="https://ko-fi.com/scbridge" target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1.5 ${linkClass}`}>
            <Heart aria-hidden="true" className="h-4 w-4" />
            Support SC Bridge
          </a>
          <a href="https://robertsspaceindustries.com/en/community/fan-kit-usage-policy" target="_blank" rel="noopener noreferrer" className={linkClass}>
            <img src="/made-by-community.png" alt="Made by the Community" className="w-8 opacity-60 invert hover:opacity-90" />
          </a>
        </div>
      </div>
    </footer>
  )
}
