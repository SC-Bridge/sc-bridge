import { createContext, useContext, useLayoutEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

// A page not yet rebuilt (design §4, "How old pages coexist"). The shell paints
// the Showroom background; this restores today's navy gradient (.legacy-page in
// index.css) and the width the old layout gave each page, so an old page looks
// as it does now inside the new frame. A rebuilt page is matched by REBUILT
// and gets the Showroom width on the shell's own background instead.
const REBUILT = [/^\/ships$/, /^\/ships\/[^/]+$/, /^\/fleet$/, /^\/hangar$/, /^\/hangar-cleanup$/, /^\/insurance$/, /^\/insights$/, /^\/analysis$/, /^\/analysis\/history$/, /^\/sync-import$/, /^\/localization$/, /^\/orgs$/, /^\/orgs\/[^/]+$/, /^\/orgs\/[^/]+\/settings$/, /^\/orgs\/[^/]+\/ops\/[^/]+$/, /^\/join\/[^/]+$/, /^\/settings$/, /^\/account$/, /^\/about$/, /^\/changelog$/, /^\/privacy$/, /^\/terms$/, /^\/code-signing$/, /^\/admin(\/[^/]+)?$/, /^\/users$/]
const isRebuilt = (pathname) => REBUILT.some((re) => re.test(pathname))

// A rebuilt page whose address cannot be listed (the not-found page answers
// any address) claims the Showroom frame by calling useRebuiltPage().
const ClaimContext = createContext(null)

export function useRebuiltPage() {
  const claim = useContext(ClaimContext)
  useLayoutEffect(() => {
    claim?.(true)
    return () => claim?.(false)
  }, [claim])
}

function widthFor(pathname) {
  if (pathname === '/fps-loadout') return 'p-4'
  if (pathname.startsWith('/components')) return 'px-3 py-6'
  return 'max-w-7xl mx-auto p-6'
}

// One tree for both looks, so a claim changes classes without remounting the page.
export default function LegacyPage({ children }) {
  const { pathname } = useLocation()
  const [claimed, setClaimed] = useState(false)
  const rebuilt = claimed || isRebuilt(pathname)
  return (
    <ClaimContext.Provider value={setClaimed}>
      <div className={rebuilt ? 'flex-1' : 'legacy-page flex-1'}>
        <div className={rebuilt ? 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-10' : widthFor(pathname)}>{children}</div>
      </div>
    </ClaimContext.Provider>
  )
}
