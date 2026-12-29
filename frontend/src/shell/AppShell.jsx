import { useLocation } from 'react-router-dom'
import { useStatus } from '../hooks/useAPI'
import { areaForPath, visiblePages } from './navigation'
import TopBar from './TopBar'
import AreaBar from './AreaBar'
import Footer from './Footer'

// The page frame: every page gets the Showroom width on the theme background.
// FPS loadout and Components keep the full width their many columns need.
function widthFor(pathname) {
  if (pathname === '/fps-loadout') return 'p-4'
  if (pathname.startsWith('/components')) return 'px-3 py-6'
  return 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-10'
}

export function PageFrame({ children }) {
  const { pathname } = useLocation()
  return (
    <div className="flex-1">
      <div className={widthFor(pathname)}>{children}</div>
    </div>
  )
}

// The app shell (UX overhaul plan 11, design §4): top bar, the current area's
// page bar, the page in its frame, the footer. Pages outside the five areas
// (account, settings, admin) get no area bar.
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
        <PageFrame>{children}</PageFrame>
      </main>
      <Footer />
    </div>
  )
}
