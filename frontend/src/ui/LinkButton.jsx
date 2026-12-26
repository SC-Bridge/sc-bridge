import { Link } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'
import { buttonClass } from './Button'

// A link that looks like a Button. to: a page on this site. href: another
// site, opened in a new tab without an opener, and says so to screen readers.
// state goes with a `to` link (sign in passes where to come back to).
export default function LinkButton({ to, href, state, variant = 'secondary', className = '', children }) {
  const cls = `${buttonClass(variant)} ${className}`
  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
        {children}
        <ExternalLink aria-hidden="true" className="h-4 w-4" />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    )
  }
  return <Link to={to} state={state} className={cls}>{children}</Link>
}
