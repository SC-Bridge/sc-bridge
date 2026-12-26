import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeSanitize from 'rehype-sanitize'

// Text written by someone else (an AI answer) shown as headings, lists and
// tables in the Showroom colours. The HTML is sanitised, and links open in a
// new tab so the page stays where it is. components overrides how an element
// is drawn (Fleet chat turns item links into item pages).

const PROSE = [
  'prose max-w-none text-ink',
  'prose-headings:font-wide prose-headings:text-ink prose-p:text-ink prose-li:text-ink prose-strong:text-ink',
  'prose-a:text-ink prose-a:underline prose-code:text-ink prose-blockquote:text-ink-muted prose-blockquote:border-line',
  'prose-hr:border-line prose-th:text-ink prose-td:text-ink prose-thead:border-line prose-tr:border-line',
  'marker:text-ink-muted',
].join(' ')

function NewTabLink({ href, children }) {
  return <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
}

export default function Markdown({ children, components, className = '' }) {
  return (
    <div className={`${PROSE} ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize]} components={{ a: NewTabLink, ...components }}>
        {children || ''}
      </ReactMarkdown>
    </div>
  )
}
