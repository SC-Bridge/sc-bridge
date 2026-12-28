// Where every page lives (UX overhaul plan 11; tools docs/ux-overhaul/
// navigation.md). Five areas, each with its pages; every other route belongs to
// the account menu, the footer or the no-shell group. The shell test checks
// that each route in App.jsx falls in exactly one group.

// A route base matches itself and anything below it: '/hangar' matches
// '/hangar/x' but not '/hangar-cleanup'. '/' matches only '/'.
function under(bases) {
  return (path) => bases.some((b) => (b === '/' ? path === '/' : path === b || path.startsWith(`${b}/`)))
}

// A page in an area. bases: the routes it covers (its detail pages and any
// old addresses); the first page is the area's landing page. flag: a feature
// flag from /api/status that must be on for the page to be listed.
function p(label, to, bases = [to], flag) {
  return { label, to, flag, bases, matches: under(bases) }
}

function area(id, label, pages) {
  return { id, label, to: pages[0].to, pages, matches: under(pages.flatMap((pg) => pg.bases)) }
}

export const AREAS = [
  area('ships', 'Ships', [
    p('Ship Database', '/ships', ['/ships', '/salvageable', '/loadout']),
    p('Paints', '/paints'),
    p('Components', '/components/weapons', ['/components']),
  ]),
  area('gear', 'Gear', [
    p('Item Finder', '/loot'),
    p('Crafting', '/crafting'),
    p('FPS loadout', '/fps-loadout', undefined, 'fpsLoadout'),
    p('NPC loadouts', '/npc-loadouts'),
  ]),
  area('verse', 'The verse', [
    p('Locations', '/poi'),
    p('Missions', '/missions', ['/missions', '/contracts']),
    p('Shops', '/shops'),
    p('Trade', '/trade'),
    p('Mining', '/mining'),
    p('Careers and roles', '/careers'),
    p('Law system', '/law'),
  ]),
  area('hangar', 'My hangar', [
    p('Overview', '/', ['/']),
    p('Fleet', '/fleet'),
    p('Hangar', '/hangar'),
    p('Hangar cleanup', '/hangar-cleanup', undefined, 'hangarCleanup'),
    p('Insurance', '/insurance'),
    p('Insights', '/insights', ['/insights', '/analysis']),
    p('Sync and import', '/sync-import'),
    p('Localization builder', '/localization'),
  ]),
  area('orgs', 'Orgs', [
    p('Orgs', '/orgs', ['/orgs', '/join']),
  ]),
]

// Routes outside the five areas (navigation.md, "Outside the five areas").
// The footer's pages sit in the shell with no area bar (since plan 56).
export const ROUTE_GROUPS = [
  ...AREAS,
  { id: 'account', matches: under(['/account', '/settings', '/admin', '/users', '/ui-kit']) },
  { id: 'footer', matches: under(['/about', '/changelog', '/privacy', '/terms', '/code-signing']) },
  { id: 'no-shell', matches: under(['/login', '/register', '/forgot-password', '/reset-password', '/2fa', '/verify-email', '/accept-invitation', '/u']) },
]

export function groupForPath(path) {
  return ROUTE_GROUPS.find((g) => g.matches(path)) ?? null
}

export function areaForPath(path) {
  return AREAS.find((a) => a.matches(path)) ?? null
}

// The area's pages a player may see: flagged pages only while their flag is on.
export function visiblePages(a, features) {
  return a.pages.filter((pg) => !pg.flag || features?.[pg.flag])
}
