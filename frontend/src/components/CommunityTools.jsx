import { ExternalLink } from 'lucide-react'
import { focusRing } from '../ui/focusRing'

export const TOOLS = [
  {
    name: 'CCU Game',
    url: 'https://ccugame.app/',
    logo: '/partners/ccugame.png',
    description: 'Find the cheapest upgrade path to any ship. Scans your hangar, buyback, and the pledge store to build optimal CCU chains.',
  },
]

// Other players' tools that work with your fleet, each opening in a new tab.
export default function CommunityTools() {
  return (
    <section aria-labelledby="community-tools" className="space-y-3">
      <h2 id="community-tools" className="font-wide text-lg font-semibold text-ink">Community tools</h2>
      <ul className="space-y-3">
        {TOOLS.map((tool) => (
          <li key={tool.name}>
            <a
              href={tool.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex items-start gap-3 rounded-xl border border-line bg-surface-card p-4 text-ink transition-colors hover:bg-surface-raised ${focusRing}`}
            >
              <img src={tool.logo} alt="" className="mt-1 h-8 w-8 shrink-0 rounded" />
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex items-center gap-2 text-base font-semibold">
                  {tool.name}
                  <ExternalLink aria-hidden="true" className="h-4 w-4 text-ink-muted" />
                  <span className="sr-only">(opens in a new tab)</span>
                </span>
                <span className="block text-sm text-ink-muted">{tool.description}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
