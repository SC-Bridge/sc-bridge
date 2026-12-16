import { useLocation } from 'react-router-dom'
import { useStatus } from '../hooks/useAPI'
import { areaForPath, visiblePages } from './navigation'
import TopBar from './TopBar'
import AreaBar from './AreaBar'
import Footer from './Footer'

// The app shell (UX overhaul plan 11, design §4): top bar, the current area's
// page bar, the page, the footer. Pages outside the five areas (account,
// settings, admin) get no area bar.
export default function AppShell({ children }) {
  const { pathname } = useLocation()
  const { data: status } = useStatus()
  const area = areaForPath(pathname)

  return (
    <div className="flex min-h-screen flex-col bg-surface-page text-ink">
      <a href="#main-content" className="skip-link">Skip to content</a>
      <TopBar current={area} />
      {area && <AreaBar area={area} pages={visiblePages(area, status?.features)} pathname={pathname} />}
      <main id="main-content" tabIndex={-1} className="flex flex-1 flex-col">
        {children}
      </main>
      <Footer />
    </div>
  )
}
