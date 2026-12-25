// A short status label on a card or row ("Duplicate ship", "Owned"). Not a
// control: a filter chip is Pill. The words carry the meaning; strong only
// raises the contrast for the one label that matters most on a card. title is
// the longer explanation, shown on hover.
export default function Tag({ strong = false, title, className = '', children }) {
  const tone = strong ? 'border-ink text-ink' : 'border-line text-ink-muted'
  return (
    <span title={title} className={`inline-flex items-center whitespace-nowrap rounded-full border px-3 py-0.5 text-sm ${tone} ${className}`}>
      {children}
    </span>
  )
}
