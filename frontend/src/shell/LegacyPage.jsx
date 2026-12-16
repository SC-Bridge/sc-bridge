import { useLocation } from 'react-router-dom'

// A page not yet rebuilt (design §4, "How old pages coexist"). The shell paints
// the Showroom background; this restores today's navy gradient (.legacy-page in
// index.css) and the width the old layout gave each page, so an old page looks
// as it does now inside the new frame. Remove a page from it when it is rebuilt.
function widthFor(pathname) {
  if (pathname === '/fps-loadout') return 'p-4'
  if (pathname.startsWith('/components')) return 'px-3 py-6'
  return 'max-w-7xl mx-auto p-6'
}

export default function LegacyPage({ children }) {
  const { pathname } = useLocation()
  return (
    <div className="legacy-page flex-1">
      <div className={widthFor(pathname)}>{children}</div>
    </div>
  )
}
