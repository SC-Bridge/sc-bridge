import { useLocation } from 'react-router-dom'
import { useStatus } from '../../hooks/useAPI'
import PageHeader from '../../ui/PageHeader'
import LinkList from '../../ui/LinkList'
import { PageSearch } from '../../shell/SiteSearch'
import { useRebuiltPage } from '../../shell/LegacyPage'
import { AREAS, visiblePages } from '../../shell/navigation'
import { MEASURE, useDocTitle } from './SiteDoc'

// Any address no route answers (UX overhaul plan 56). Inside the site frame
// (Gavin's call), with search and the five areas on the page itself.
export default function NotFound() {
  useRebuiltPage()
  useDocTitle('Page not found')
  const { pathname } = useLocation()
  const { data: status } = useStatus()

  // Each area with its pages under it; an area whose one page has its own name
  // (Orgs) needs no second line.
  const areas = AREAS.map((a) => {
    const pages = visiblePages(a, status?.features).map((pg) => pg.label)
    const detail = pages.length === 1 && pages[0] === a.label ? undefined : pages.join(', ')
    return { key: a.id, label: a.label, to: a.to, detail }
  })

  return (
    <div className={`${MEASURE} space-y-10`}>
      <PageHeader
        title="Page not found"
        description="There’s no page at this address. The link may be wrong, or the page may have moved."
      />
      <p className="break-words text-base text-ink-muted">
        You asked for <span data-code className="font-mono text-ink">{pathname}</span>
      </p>
      <section className="space-y-3">
        <h2 className="font-wide text-xl font-semibold text-ink">Search for it</h2>
        <PageSearch />
      </section>
      <section className="space-y-3">
        <h2 className="font-wide text-xl font-semibold text-ink">Or pick an area</h2>
        <LinkList label="Areas of SC Bridge" items={areas} />
      </section>
    </div>
  )
}
