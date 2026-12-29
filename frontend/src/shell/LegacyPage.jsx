import { useLocation } from 'react-router-dom'

// The page frame inside the app shell, on the shell's own background. Every
// page is rebuilt (plan 58), so none keeps the old navy background any more;
// plan 59 folds this into the shell. FPS loadout and Components keep the full
// width their many columns need.
function widthFor(pathname) {
  if (pathname === '/fps-loadout') return 'p-4'
  if (pathname.startsWith('/components')) return 'px-3 py-6'
  return 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-10'
}

export default function LegacyPage({ children }) {
  const { pathname } = useLocation()
  return (
    <div className="flex-1">
      <div className={widthFor(pathname)}>{children}</div>
    </div>
  )
}
