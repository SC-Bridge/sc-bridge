import { useLocation } from 'react-router-dom'

// A page not yet rebuilt (design §4, "How old pages coexist"). The shell paints
// the Showroom background; this restores today's navy gradient (.legacy-page in
// index.css) and the width the old layout gave each page, so an old page looks
// as it does now inside the new frame. A rebuilt page is matched by REBUILT
// and gets the Showroom width on the shell's own background instead.
const REBUILT = [/^\/ships$/, /^\/ships\/[^/]+$/, /^\/fleet$/, /^\/hangar$/, /^\/hangar-cleanup$/, /^\/insurance$/, /^\/insights$/, /^\/analysis$/, /^\/analysis\/history$/, /^\/sync-import$/, /^\/localization$/, /^\/orgs$/, /^\/orgs\/[^/]+$/, /^\/orgs\/[^/]+\/settings$/, /^\/orgs\/[^/]+\/ops\/[^/]+$/, /^\/join\/[^/]+$/, /^\/settings$/, /^\/account$/]
const isRebuilt = (pathname) => REBUILT.some((re) => re.test(pathname))

function widthFor(pathname) {
  if (pathname === '/fps-loadout') return 'p-4'
  if (pathname.startsWith('/components')) return 'px-3 py-6'
  return 'max-w-7xl mx-auto p-6'
}

export default function LegacyPage({ children }) {
  const { pathname } = useLocation()
  if (isRebuilt(pathname)) {
    return (
      <div className="flex-1">
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-10">{children}</div>
      </div>
    )
  }
  return (
    <div className="legacy-page flex-1">
      <div className={widthFor(pathname)}>{children}</div>
    </div>
  )
}
