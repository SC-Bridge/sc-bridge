import DOMPurify from 'dompurify'
import { PROSE } from './prose'

// HTML written on another site (an org's charter on RSI) shown in the
// Showroom colours. It is sanitised before it reaches the page, and links
// open in a new tab so the page stays where it is.

function sanitised(html) {
  const clean = DOMPurify.sanitize(html || '')
  const box = document.createElement('div')
  box.innerHTML = clean
  for (const a of box.querySelectorAll('a[href]')) {
    a.setAttribute('target', '_blank')
    a.setAttribute('rel', 'noopener noreferrer')
  }
  return box.innerHTML
}

export default function RichText({ html, className = '' }) {
  return <div className={`${PROSE} ${className}`} dangerouslySetInnerHTML={{ __html: sanitised(html) }} />
}
