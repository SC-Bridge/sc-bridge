# SC Bridge — Project Context

## What This Is
A Star Citizen companion web app (`scbridge.app`). Tracks ships, fleet composition, insurance, loot
data, and item stats. Deployed as a Cloudflare Worker with a D1 database and React SPA frontend.

## Tech Stack
- **Backend:** TypeScript, Hono framework, Cloudflare Workers
- **Database:** Cloudflare D1 (SQLite dialect), 185 migrations
- **Frontend:** React SPA (Vite), Tailwind CSS, Lucide icons, Recharts
- **Auth:** Better Auth v1.4.18 with Kysely D1 dialect
- **Deployment:** `wrangler deploy` via GitHub Actions on push to `main` or `staging`

## Architecture

### Backend (`/src/`)
- `index.ts` — Hono app entry point. Registers all routes and global middleware (CORS with pinned extension IDs, auth with user-status check, logging, security headers incl. CSP/HSTS, body size limit).
- `lib/types.ts` — `Env`, `HonoEnv`, shared TypeScript types
- `lib/auth.ts` — `createAuth(env)` factory; cached per isolate via WeakMap
- `lib/logger.ts` — Structured JSON logging to Workers Observability
- `lib/crypto.ts` — ENCRYPTION_KEY validation and use
- `lib/slug.ts` — Slug generation utilities
- `lib/utils.ts` — Shared utilities (`concurrentMap`, etc.)
- `lib/cfImages.ts` — Cloudflare Images upload helpers
- `lib/email.ts` — Email sending via Resend API
- `lib/constants.ts` — Shared constants
- `lib/change-history.ts` — User change history logging
- `lib/gravatar.ts` — Gravatar URL generation
- `lib/password.ts` — Password utilities
- `lib/rsi.ts` — RSI API client helpers
- `lib/validation.ts` — Zod input validation helpers (`validate` middleware wrapper, shared schemas)
- `lib/cache.ts` — KV read-through cache (`cachedJson`, `resolveVersionId`, `purgeByPrefix`, `cacheSlug`)
- `lib/fleet-import.ts` — Fleet/pledge import helpers (`executeFleetSwap`, `executeTableSwap`, vehicle matching)
- `lib/uex.ts` — UEX Corp API sync: fetches community-reported prices, updates terminal_inventory, auto-purges KV cache

### Routes (`/src/routes/`)
- `fleet.ts` — User fleet CRUD, ship custom names
- `vehicles.ts` — Vehicle reference data (specs, images, components)
- `paints.ts` — Paint variants
- `import.ts` — HangarXplor JSON import + hangar-sync extension import (insert-then-swap for all tables)
- `settings.ts` — User settings
- `sync.ts` — Trigger RSI image syncs
- `analysis.ts` — Fleet gap analysis, redundancy detection
- `account.ts` — Account management, email verification, 2FA
- `orgs.ts` — Organisation management (members-only visibility, no public profiles)
- `ops.ts` — Org Ops: structured operations with lifecycle, payouts, public join codes, ratings
- `reputation.ts` — Player reputation: public reputation summary per user
- `admin.ts` — Admin-only operations (CF Images bulk upload, invites, version management)
- `debug.ts` — `/api/debug/imports` — vehicle linkage, fleet counts
- `migrate.ts` — On-demand migration trigger
- `loot.ts` — Loot database, collection, wishlist, POI endpoints
- `contracts.ts` — Contract data
- `patches.ts` — Game version/patch endpoints
- `gamedata.ts` — Game reference data: shops, trade commodities, factions, laws, reputation, careers, missions, weapon racks, suit lockers, NPC loadouts

### Database (`/src/db/`)
- `queries.ts` — All D1 prepared statements. Single source of truth for DB access.
- `migrations/` — Sequential `NNNN_description.sql` files. Applied via `npx wrangler d1 migrations apply sc-companion --remote`.
- `CONVENTIONS.md` — Full DB conventions reference. Read this before writing any migration or query.

### Sync (`/src/sync/`)
- `rsi.ts` — RSI API sync: ship + paint images from public GraphQL API (ship image sync is a no-op — all ships have CF Images)
- `pipeline.ts` — Sync pipeline orchestration (RSI image sync only; paint metadata comes from DataCore extraction scripts, not live sync)

### Frontend (`/frontend/src/pages/`)
React SPA. 41 page components including: `Dashboard`, `FleetTable`, `ShipDB`, `ShipDetail`,
`Insurance`, `Analysis`, `AnalysisHistory`, `Insights`, `Import`, `Account/`, `LootDB/`, `POI`, `POIDetail`,
`Missions/`, `Orgs`, `OrgProfile`, `OrgSettings`, `Settings`, `Admin/`,
`SignIn/` (sign-in flows), `Shops/`, `Trade/`, `LawSystem`, `Careers`,
`Mining/`, `PaintBrowser`, `NPCLoadouts`, `ArmorSetDetail`, `Crafting/`,
`Site/` (About, Changelog, Privacy, Terms, Code signing, not found).

**Public pages** (no login required): All Game Data pages (loot, POI, contracts, shops, trade, mining, NPC loadouts), all Reference pages (ships, paints, careers, reputation, law), About, crafting.

**Feature-flagged**: Org Ops — hidden in production via `features.ops` from `/api/status` (ENVIRONMENT-based).

All filter/sort/pagination state uses URL query strings (`useSearchParams`) for deep-linking.

`LootDB/` is the Item Finder (rebuilt on the Showroom kit in UX overhaul plans 21–23):
- `index.jsx` — Item Finder list: category strip, filters, tiles/rows, compare, saved builds; old `/loot?build=ID` redirects to the build's detail page
- `itemFinder.js` — Pure list rules: address params, matching, order, tile numbers, category names
- `filterDimensions.js` — Sub-type filters each category offers
- `CategoryStrip.jsx` — Category pills with counts
- `ItemEntry.jsx` — One item as a tile or row, linking to its detail page
- `FeaturedItem.jsx` — Today's item panel
- `YourCollection.jsx` — Signed-in collection summary and wishlist shopping list
- `CompareBar.jsx`, `CompareTable.jsx` — Items chosen to compare, side by side
- `ItemDetail.jsx` — The one item detail page for every category (at `/loot/:uuid/detail`; `?build=ID` shows a saved build). `/loot/:uuid` redirects here. NPC loadouts and Fleet Chat link to it; there is no slide-over any more
- `detailFacts.js` — Pure helpers for the detail page: key numbers (armour = six resistances), stat groups, and place/shop/NPC/mission/blueprint rows
- `ReportPriceDialog.jsx` — Report a player price (kit Dialog, sheet on phones)
- `LootItemRedirect.jsx` — `/loot/:uuid` → `/loot/:uuid/detail`
- `setFacts.js` — Pure helpers for the armour set page (`pages/ArmorSetDetail.jsx`, `/loot/sets/:setSlug`): pieces head to toe, per-piece resistances, where-to-find merged across pieces
- `lootHelpers.js` — `extractSetName`, `buildShoppingList`, build multipliers, staleness

`Crafting/` is rebuilt on the Showroom kit in UX overhaul plans 24 and 25:
- `CraftingTabs.jsx` — Crafting's header and tab row (Blueprints `/crafting`, Quality sim `/crafting/sim`, My blueprints `/crafting/saved`); every Crafting page renders inside it
- `Blueprints.jsx` — Blueprint list: category strip (`?type`, remembered in localStorage `blueprintType`), search `?q`, sub-filters `?f_<axis>`, signed-in Show `?state` (owned, wishlist, sim = saved builds), tiles/rows (`blueprintView`), compare
- `BlueprintEntry.jsx` — One blueprint or saved build as a tile or row; Compare, Owned, wishlist and Quality sim sit beside the tile link
- `BlueprintCompare.jsx` — Compare bar and side-by-side table (max 3, one category)
- `BlueprintDetail.jsx` — `/crafting/:id` on DetailLayout: materials linked to `/mining/element/:id`, places to mine linked to `/mining/location/:id` (needs `useMining`; rows show unlinked if it fails), how to get it, tabs Materials / Quality sim (`?tab=quality`, `?build=ID`)
- `blueprintFacts.js` — Pure list and detail rules. Armour resistance shows `(1−v)%` like the item page (the stored value is a damage multiplier); ammo blueprints are titled by `bp.name` (their `base_stats.item_name` is the gun)
- `v2/` keeps only `statConfig`, `computeMaxStats` and `blueprintCategory`, which the new pages use
- `QualitySimPage.jsx` — `/crafting/sim`: category strip (`?type`, old names like `weapons` still open), search `?q`, list of blueprints whose materials change a stat; `?bp=ID` shows that blueprint's simulator
- `QualitySim.jsx` — The simulator (also the detail page's Quality sim tab): a slider per material, a "What crafting changes" table, "Not changed by crafting" facts; signed in, named builds (Select "Build", save, update, save as new, delete)
- `QualitySlider.jsx` — One material on the kit `ui/Slider` (the only tab stop; arrows ±1, Page Up/Down ±50, Home/End); a drag snaps to the quarter marks, keys never do. FPS loadout's ItemBench uses it too
- `SavedBlueprints.jsx` — `/crafting/saved` (public route: signed out it explains itself and offers sign in): owned, wishlist, made count, builds, filter `?show` (owned, wishlist, sim)
- `simFacts.js` — Pure rules for the simulator rows and My blueprints

`FpsLoadout/` (`/fps-loadout`, behind `RequireAuth` and the `fpsLoadout` flag) is rebuilt on the Showroom kit in UX overhaul plans 26 and 27:
- `index.jsx` — PageHeader and the "still being built" note around `LoadoutContainer`
- `LoadoutContainer.jsx` — All state, drag and drop (one DndContext) and saving; renders the loadout bar (Select "Loadout", Duplicate, New loadout), save messages (status when saved, alert with Dismiss when not), then Your kit, Craft bench and Item source panels (two columns from lg, three from xl) and Totals. Loading and error states (with retry) cover the loadouts and crafting requests
- `MyLoadout.jsx` — Slot tiles grouped Weapons, Armour, Grenades, Pens, Utility, Mags; each tile names its item, slot and "Owned" / "On your wishlist" in words. Exports `labelForSlotKey` (fixed and family slot names)
- `ItemBench.jsx` — Craft bench: draggable header, a `QualitySlider` per material, attachment drop zones, `StatsGrid` or `ArmourStatsGrid` (cells from `statCells.jsx`)
- `ItemSource.jsx` — The picker for the chosen slot (plan 27), like the ship part picker: only what fits, key numbers, sort, filters (maker, damage type, weight; magazines kept to the loadout's weapons), the player's designs apart, and attachments the bench weapon takes. Choose runs the same action as dropping the row (saves to the slot at once; attachments fit on the bench). Rows drag too. On phones (below md) the panel is hidden and Your kit opens it in a `Sheet` with dragging off
- `pickerItems.js` — Pure picker rules: what fits a slot (via `dnd.isValidTarget`), numbers per kind (armour shows damage stopped, (1−v)), sort and filters
- `SavedBuilds.jsx` — Saved bench builds; delete asks first in a Dialog
- `LoadoutStats.jsx` — Totals tables (weapons; armour resistances per piece and a sum)
- Slot and attachment icons are the game's one-colour SVGs in `/inventory-assets/`, drawn with `ui/MaskIcon` so they take the text colour

`NPCLoadouts/` (`/npc-loadouts`) is rebuilt on the Showroom kit in UX overhaul plan 28:
- `index.jsx` — Faction list (kit `LinkList`, filter by name), then one faction (`?faction=code`): breadcrumb, `Pagination` (`?page=N`), each loadout a kit `Disclosure` (`&loadout=name` opens that one, as item detail pages link). Each item with an item page links to `/loot/:uuid/detail`
- `npcFacts.js` — Pure rules: body and cosmetic parts hidden, readable names when the data has only the internal one, slot names head to toe, loadout titles (drops the `SLoadoutAssortment.` prefix), faction rows

`POI/index.jsx` is `/poi`, the Locations list, rebuilt on the Showroom kit in UX overhaul plan 29 (the rest of `POI/` is the detail page's parts):
- Kit `Tabs` kept in `?section` (containers default, shops, npcs); switching tab drops the other tab's filters. Filters `?q`, `?group` (location type), `?system`, `?shoptype`, `?view=rows`, `?page`
- Loot locations: a system only where the key names one (`*_Pyro`, `Cave_Daymar_*`, `WelcomeToNyx`…); every other location is "any system" and stays listed whatever system is chosen, with a note saying how many. Tiles and rows have no render (`stage={false}`)
- Shops: placed in their system through `lib/locationHierarchy`; a row opens `ShopStockDialog` (kit Dialog, sheet on phones) with the stock and prices; a row links to `/loot/:uuid/detail` when the inventory row's `loot_uuid` is set (the endpoint returns `loot_map.uuid AS loot_uuid`)
- `locationsList.js` — Pure rules for all three tabs. Rarity counts are pool counts, not item counts: only the rarest is shown ("Finds up to legendary"). NPC faction rows link to `/npc-loadouts?faction=code` (NPC loot is keyed by loadout, not faction)

The location detail pages are rebuilt in UX overhaul plan 30 (`POI/`):
- `LocationDetail.jsx` — `/poi/:slug` and `/poi/:type/:slug`. A location: `Breadcrumb` of its parents (each a `/poi/` link), `DetailLayout stage={false}` (no render for places), then Shops (`/poi/shop/:slug`), Missions (`/missions?q=title`; missions have no page of their own; known placeholders like `{ReputationRank} Rank - ` are tidied, and titles that are raw keys like `{DataHeistTitle_VH}` are left out with a count), Loot, Places inside (`usePOIChildren` by the canonical slug; a 404 means none) and Nearby (siblings, "See every place in X" → `/poi/at/:parent` when cut at 12). An alias address (`/poi/Kareah`) stays as it is: loot is keyed by the alias and the canonical slug has none. When the POI API returns 404 (a cave or outpost off the star map: most of the Locations list), the page shows that place's loot from `/loot/locations/container/:key` instead; "No such location" only when that is empty too. `/poi/shop/:slug` renders `ShopDetail`; `/poi/npc/:code` redirects to `/npc-loadouts?faction=code`
- `LocationLoot.jsx` — loot pools with per roll / per container odds, or (`items`) a place off the star map's flat list with per container odds; `?q`, `?kind`, `?quality` in the address; a pool shows 60 items and a Show all button
- `ShopDetail.jsx` — one shop's priced stock (`/loot/locations/shop/:slug`, which matches slug or name); `?q`, `?cat` in the address; items with a loot entry link to `/loot/:uuid/detail`
- `LocationChildren.jsx` — `/poi/at/:parentSlug`: every place inside a location; `?q`, `?active=1`
- `ItemRows.jsx` — item rows (thumbnail, linked name, labelled values) shared by the shop page, loot and `ShopStockDialog`
- `locationFacts.js` — pure rules for these pages (named apart from `LocationDetail.jsx`: on Windows the two names would be the same import). Mission titles and kinds come from `pages/Missions/missionsList.js`; a mission whose title has a placeholder links with `&templates=1`
- Filters kept in the address use `hooks/useAddressFilters.js` (shared with `/missions`)

`Missions/` is `/missions`, rebuilt on the Showroom kit in UX overhaul plan 31 (`/contracts` redirects here; `Contracts.jsx` and `Missions.jsx` are gone):
- `index.jsx` — Missions and NPC contracts in one list: kit `Tabs` in `?view` (all, factions, reputation), `KeyNumbers`, search `?q`, `FilterBar` with Faction `?giver`, Type `?cat`, "Pays at least" `?pay` (10k/25k/50k/100k; pay-varies missions show only under Any), Source `?source`, Sort `?sort`/`?dir`. Flat list by name, 50 a page (`?page`); "Group by faction" `?group=1` (old default was grouped; `?group=0` still opens flat). Templates hidden unless `?templates=1` (their placeholders in [brackets]). Filters a link set without a control (`?type`, `?rep`, `?guild`) are named with a "Show all missions" button. `?highlight=<contract id>` opens that contract on its page and scrolls to it
- `MissionRow.jsx` — one row, a kit `Disclosure`: closed shows title, faction, type and pay (or the change to `?rep`); open shows the briefing, CrimeStat warnings, the reward link, a `FactList`, what to deliver, missions to do first and reputation links
- `MissionFactions.jsx`, `MissionReputation.jsx` — the Factions (Tiles, blueprint givers first) and Reputation (LinkLists) tabs; their givers request has its own retry
- `missionsList.js` — pure rules: rows from missions + contracts, folding per-planet repeats, filters, sort, pages, facts; `missionKind` and `tidyMissionTitle` are shared with the location pages. `highlightedRow` finds `?highlight=` (a contract id, or `m-<id>` for a board mission, folded repeats included); a highlighted template turns templates on. A row's faction links to `/missions/faction/:slug` when that faction has a page, else to `?giver=`

The mission and faction pages are rebuilt in UX overhaul plan 32 (`Missions/`; the old `pages/MissionDetail.jsx`, `pages/FactionDetail.jsx` and `hooks/useGoBack.js` are gone):
- `MissionDetail.jsx` — `/missions/:key`, one mission type of one faction, on `DetailLayout` with the faction logo as the picture (`lib/factionLogos`): title is the type, the faction under it; Difficulty (rank needed, reputation earned), Blueprint rewards (tiles by kind, 8 then Show all; blueprints named only by a class key are counted, not shown) and Where it sends you (`/poi/` kinds of place). 404 → "No such mission"
- `FactionDetail.jsx` — `/missions/faction/:slug`: logo, facts, reputation ranks in a `Disclosure` (ranks named by UUID are skipped), Type `?type=` (raw category, any case), Mission types (links to `/missions/:key`; same-named types told apart by their key) and Missions and contracts (links to `/missions?highlight=…`, per-planet repeats folded; a reward in words goes on the second line). Old `?mission=gen-…/pu-…/contract-…` links redirect. 404 → "No such faction"
- `missionPages.js` — pure rules for both pages (type names, tiers, blueprint groups, places, faction facts with "N/A" left out, faction rows, the giver → faction slug map)

`Shops/` is `/shops`, rebuilt on the Showroom kit in UX overhaul plan 33 (the old `pages/Shops.jsx` slide-over is gone):
- `index.jsx` — "Looking for an item?" search that opens the Item Finder (`/loot?q=…`; an item's page lists its shops), then every shop that stocks something: search `?q`, Shop type `?type` (a type no shop has, like the old Admin or Event, means any), System `?system`, Place `?loc` (`unlocated` = none listed), 50 a page `?page`. Each row (kit `LinkList` with `place`) links the shop to `/poi/shop/:slug` (the whole row) and its place to the place's page
- `shopsList.js` — pure rules on top of `POI/locationsList.js` `shopRows`: `placeLink` (a place's name with punctuation turned to hyphens; the location API's fuzzy match drops the punctuation from star map names too, `resolvePOILocationFuzzy` in `src/db/queries.ts`); gateways, Checkmate Station and Green Imperial Housing Exchange map to their star map slug; Port Olisar, "Outposts" and "Rest Stops" have no page and stay plain text

`Trade/` is `/trade`, rebuilt on the Showroom kit in UX overhaul plan 34 (the old `pages/TradeCommodities.jsx` card grid is gone):
- `index.jsx` — one kit `LinkList` row per commodity with its best buy (lowest) and best sell (highest) (`values`); search `?q`, Category `?cat`, Place `?loc`, Trade `?trade` (buy, sell; the old page's links keep working), commodities with no price hidden unless `?unpriced=1`. A row opens `?commodity=slug`: a kit Dialog (sheet on phones) with best buy and sell and the prices at every place in `ui/DataTable` (a table from sm up, labelled values per place on phones); places link to `/poi/:slug`
- `tradeList.js` — pure rules: rows from `/api/gamedata/trade` (listings without a price left out), filters, options, the open/close address. The data is thin: the UEX commodity price sync wrote nothing on staging or prod in December 2026, so most commodities show no price

`Mining/index.jsx` is `/mining`, the mining guide's landing page, rebuilt on the Showroom kit in UX overhaul plan 35 (the old cards, Mining `FilterBar` and `StatsRow` are gone; the detail pages are plan 36, the rock calculator plan 37):
- Kit `Tabs` in `?tab` (ores default, locations, equipment, calculator, compositions, refining); a tab switch keeps only `?q` (the calculator's own `?ship` etc. stay behind). Filters `?system`, `?type` (category, kind of place or kind of equipment, matched in any case so old links like `?type=ore` open) and `?size`; rock types 50 a page `?page`
- Elements and places are `LinkList`s linking to `/mining/element/:id` and `/mining/location/:id`; equipment is `Tile`s with the 512 render, linking to `/mining/:type/:id`; rock types are `Disclosure`s with a `DataTable` of their elements; refining is a `DataTable`; the calculator tab renders `RockCalculator` unchanged
- `miningList.js` — pure rules. Where an element is found goes through each place's own `deposits` JSON (`rock_composition_uuid`) → `compositions.composition_json`: the API's deposit rows (`composition_guid`) join to nothing on staging. Resistance is a signed modifier (+50%, −40%). A rock type's `name` is its family ("Asteroid (C-Type)"); the variant from `class_name` is added only where rocks of one kind share a name. `_TEMPLATE`, test, unknown and salvage rock types are left out. A rock can list one element twice (two parts at different quality scale): both rows stay, with a Quality scale column

The mining detail pages are rebuilt on `DetailLayout` in UX overhaul plan 36 (`Mining/`; the old `QualityChart.jsx` is gone):
- `ElementDetail.jsx` — `/mining/element/:id`: key numbers (instability, signed resistance, places), facts, Where to find it (`LinkList` to `/mining/location/:id`, the best share first) and Rock types it is in (`DataTable`)
- `LocationDetail.jsx` — `/mining/location/:id`: elements found there (linked), rocks grouped Ship / Vehicle / Hand mining (salvage and plants left out; Rarity and cluster columns only where a rock has them) and a quality spread per kind of rock with `ui/ShareBars`. The spread is matched by name (`qualityFor`): an override named for the rock (`…_QualityOverride_Torite`), else the Pyro override in Pyro, else the tier's default; creature and `_TEMPLATE` spreads never match. The old "Recommended lasers" is gone (it had no basis); the page links to the Rock calculator instead
- `EquipmentDetail.jsx` — `/mining/:type/:id` (laser, module, gadget; anything else is "No such equipment"): the 2048 render as the picture, numbers, facts and each modifier with whether it helps or hurts
- `MiningDetailParts.jsx` — what the three share: `WithMining` (loading and error with retry), `Section`, `NotFound`
- `miningPages.js` — pure rules for all three (named apart from the page files). Places come from each place's own `deposits` JSON, as in `miningList.js`
- `ui/ShareBars.jsx` — a kit part: how a whole splits into parts, each row with its percentage in words and a bar (`bg-accent` on `bg-line`) for the eye only

The rock calculator (`/mining?tab=calculator`) is rebuilt on the Showroom kit in UX overhaul plan 37 (`Mining/`); its maths and address params (`ship`, `l<N>`, `m<i>-<j>`, `gadget`, `rock`, `el` via `loadoutCodec`) are unchanged:
- `RockCalculator.jsx` — kit Selects for ship, laser per slot (a fieldset per slot), modules (grouped Active / Passive with `<optgroup>`) and gadget; the verdict in words ("Can crack" / "Can't crack", best case and power margin in `KeyNumbers`; under 1% shows one decimal, under 0.1% says "Under +0.1%"; times past an hour read "64h 26m"); stability in words with a `ZoneBar`; what's in the rock as a `DataTable` with difficulty in words; bonuses in a `Disclosure` saying help or hurt (`modifierRows` from `miningPages.js`). Saved loadouts: account (`prefs.miningLoadouts`) when signed in, localStorage otherwise; delete asks first in a Dialog. A rock with no figures says so
- The charge window ("When to release") is hidden on Gavin's call: on staging data it put 62 of 261 rock variants past 100%, and the old "past 90% is a catastrophic shatter" line had no game-data source. Bring it back only after the window maths is checked against the game files
- `MassSlider.jsx` — the kit `ui/Slider` (arrows ±100, Page Up/Down ±1,000, value as text) plus an "Exact number" box (commit on Enter or leaving it, kept in range, bad text reverts) and a reset
- `DepositPicker.jsx` — two kit Selects: Rock, then "Dominant element (optional)"
- `ui/ZoneBar.jsx` — a kit part: stretches of a 0–1 scale on one bar, for the eye only. `ui/Select` takes `{ label, options }` entries as option groups

`Careers/` is `/careers`, rebuilt on the Showroom kit in UX overhaul plan 38 (the old `pages/Careers.jsx` expandable cards are gone):
- `index.jsx` — kit `Tabs` in `?tab` (careers default, roles; a tab switch keeps only `?search`). Each career or role is a `LinkList` row to `?career=slug` or `?tab=roles&role=slug`, which shows its ships as `Tile`s linking to `/ships/:slug`, 48 a page (`?page`), with a `Breadcrumb` back. `?search` finds careers or roles by name or by a ship in them ("Has the Anvil Carrack"; that row's link keeps the search), and on a chosen one searches its ships. An unknown or hidden slug says "No such career/role"
- `careersList.js` — pure rules. Careers and roles with no ships, and the game's "Placeholder" entries, are left out (Gavin's call); a ship with no slug is left out and logged. The old "Missions" links are gone (Gavin's call): ship careers are not mission types, and on staging most of them opened an empty missions list

`LawSystem/` is `/law`, rebuilt on the Showroom kit in UX overhaul plan 39 (the old `pages/LawSystem.jsx` cards are gone):
- `index.jsx` — kit `Tabs` in `?tab` (infractions default, jurisdictions; a tab switch keeps only `?search`). Infractions are grouped Felonies then Misdemeanors, each a `Disclosure` opening to its description, a `FactList` (felony merits, how long it stays on your record, cool-off, escalated fine), triggers in words and the jurisdictions that change it. A jurisdiction is a `Disclosure` opening to its facts (base fine, most stolen goods, prison, whose laws it follows) and only the infractions it changes ("Every other infraction applies as standard."), not the old 43-row list under each (Gavin's call)
- `lawFacts.js` — pure rules. Trigger codes read in words (`State_WeaponDrawn` → "Weapon drawn", Gavin's call). A name the game repeats (Trespassing (First Degree) twice, (Second Degree) three times) gets a line with its triggers and escalated fine so the entries can be told apart. `felony_merits` of -1 means none. `fine_amount` is not shown (on staging it equals the felony merits, so its meaning is unclear)

`Dashboard/` is `/`, the My hangar overview, rebuilt on the Showroom kit in UX overhaul plan 40 (the old `pages/Dashboard.jsx` charts are gone):
- `index.jsx` — signed out: what My hangar does, Sign in and Create an account, no empty panels. Signed in: the account filter (`?accts`), a card with the fleet value (Pledge/Melt via `useValueMode`, hidden when melt is unknown; `PrivacyMask` kept, so stealth mode shows a share of the real value), `KeyNumbers` (ships, cargo, lifetime insurance, flight ready, crew), the fleet as `Tile`s (12, then "See all N ships" → `/fleet`), sizes and roles as `ShareBars`, and links to the other My hangar pages. Empty fleet: "Your hangar is empty" with Sync your hangar
- `hangarOverview.js` — pure rules: one tile per ship kind, biggest first ("2 in your fleet", or "Named …"); a ship with no slug is left out and logged; "Transporter" counts as Transport (Gavin's call)
- The tiles come from `ships` in the `/api/analysis` answer (`analyzeFleet` in `src/routes/analysis.ts`, added in plan 40: fleet id, name, slug, maker, size, custom name, account, render, image), so the page makes no second request. `components/AccountFilter.jsx` and `components/PrivacyMask.jsx` now use the Showroom colours on every page that shows them

`FleetTable/` is `/fleet`, rebuilt on the Showroom kit in UX overhaul plan 41 (the old `pages/FleetTable.jsx` table and `pages/FleetTagCell.jsx` are gone; tests still import `./FleetTable`, which is this folder's `index.jsx`):
- `index.jsx` — owned ships and loaners in one list, or the line-up. Kit `Segmented` "Show the fleet as" List / Line-up in `?view`, remembered in localStorage `fleetView` (list by default, Gavin's call); category `Pill`s `?category`, search `?filter`, Size `?size`, Pack `?pack`, Tag `?tag`, Sort `?sort`/`?dir` (list only), Pledge/Melt via `useValueMode` (hidden when melt is unknown) and the totals line in `PrivacyMask`. Add In-Game ship, Clear In-Game (N) (keeps `window.confirm`), set org visibility for every ship (kit `Menu`, Undo for 5 s), `AccountFilter`, `SyncStalenessBanner`, `ShareFleetBanner`, `CommunityTools`. Re-exports `rowCategory`. Signed out, `RequireAuth signedOut={<FleetSignedOut />}` shows what the page does with Sign in and Create an account
- `fleetList.js` — pure rules: categories, values (`current_value_cents` first), packs, filters, `SORT_CHOICES`, the stored view (`readView`: address first, then localStorage) and `lineup` (one scale: a ship's real width is its side render's width × `metres_per_pixel`, else its length; biggest first; ships with no side view are named under it)
- `FleetLineup.jsx` — every ship side by side at true relative size, wrapping onto rows; each picture links to `/ships/:slug`. Always the 2048 side render: a side render's 512 is a square, angled thumbnail
- `FleetShipRow.jsx` — one ship as a card: picture, name link, notes (loaner, in game, custom name, account), pack, facts, Customize loadout (`/loadout/:slug?fleet_id=` or `?loaner_vehicle_id=&account=`), and for owned ships tags, org visibility and "Available for ops"
- `ShipTags.jsx` — a ship's tags as `Pill`s (each filters `?tag`) and a kit Dialog to edit them
- `pages/AddIngameShipModal.jsx` is on the kit Dialog (sheet on phones), with loading, error and empty states for the ship list
- `/api/vehicles` and `/api/vehicles/loaners` rows carry `length` and `side_render` (with `metres_per_pixel` and `span_m` when measured) since plan 41 (`sideRenderCols` / `withSideRender` in `src/lib/renders.ts`, shared with the ships list)
- The page frame is `PageFrame` in `shell/AppShell.jsx` (plan 59 folded `LegacyPage` into the shell): every page gets the Showroom width on the theme background; FPS loadout and Components stay full width

`Hangar/` is `/hangar`, rebuilt on the Showroom kit in UX overhaul plan 42 (the old `pages/Hangar.jsx` grid is gone; `Hangar.helpers.js` and its tests moved into the folder):
- `index.jsx` — opens on the pledges (Gavin's call), each a kit `Disclosure` that opens to its items; kit `Segmented` "Show the hangar as" Pledges / Items in `?view` (`items`; the old `?view=grid` and `?view=list` links open the item view). The item view shows 60 items, then "Show N more" (Gavin's call). Kind `Pill`s `?kind`, search `?q`, Maker `?mfr`, Sort `?sort` (newest default, oldest, value, name), `AccountFilter` `?accts`, `SyncStalenessBanner`, Pledge/Melt via `useValueMode` (hidden when melt is unknown) and the melt `KeyNumbers` in `PrivacyMask` (whole hangar for the chosen accounts, not the search). Signed out, `RequireAuth signedOut={<HangarSignedOut />}`
- `hangarList.js` — pure rules: `groupPledges` (pledges in API order, newest first; an item with no pledge is left out and logged), matching, sort, `readView`, dates, and the value lines: an item that shares its pledge says "Part of a $X pledge"; in melt mode it says what melting the pledge takes with it
- `PledgeRow.jsx` — one pledge: name, item count and value (or what it melts for); open, the pledge date, "Melting this pledge gives up a ship." in melt mode, and its items
- `HangarItem.jsx` — `PledgeItemRow` (an item inside a pledge) and `ItemTile` (the item view). RSI pictures on `Stage compact`; an item with no picture gets an empty floor, not its name twice

`HangarCleanup/` is `/hangar-cleanup` (behind the `hangarCleanup` flag), rebuilt on the Showroom kit in UX overhaul plan 43; the planner's maths stays in `lib/hangarCleanup.js` and the saving logic in `index.jsx` is unchanged:
- `index.jsx` — state, saves and account handling; kit `Segmented` "Show the cleanup as" Plan / Step by step in `?view` (`steps`). Signed out, `RequireFeature` then `RequireAuth signedOut={<HangarCleanupSignedOut />}`
- `Overview.jsx` — `Totals` (meltable, suggested, IAE rebuys and buy list, ships needing insurance, the store credit box), `TotalsBar` (planned melts, spent at IAE, credit after, "card needed" when it goes below zero; `sticky bottom-0`, so it stays on screen while the page scrolls; Gavin's call) and `Insights` (insurance as `ShareBars`, LTI tokens, redundant, meltable by type; a pledge's line jumps to its card)
- `Ledger.jsx` — every pledge as a card (Gavin's call: no table at any width): search, type `Pill`s, Flag `Select` (one flag at a time; the old page let several be ANDed), Meltable only, Sort `Select`, and "Decision for all shown pledges" with a confirming second click
- `PledgeCard.jsx` — one pledge: ship render on `Stage compact`, what it melts for, facts, the suggestion and flags as kit `Tag`s, the Decision `Select` and Show details (why, CCU chain, IAE rebuy price, contents)
- `BuyList.jsx` — every pledgeable ship as a row, 50 then "Show N more" (Gavin's call); a ticked ship shows its price box and "After buying"
- `ProcessView.jsx`, `AccountsOverview.jsx` — the numbered steps, and the per-account money and plans when several accounts are chosen
- `ui.jsx` — `MoneyInput` (kit `TextField` that commits on Enter or leaving it), `DECISIONS`, `count`, `PANEL`. `pages/Account/RsiAccountsSection.jsx` used to borrow the old `Pill` from here; it now has its own copy until its plan
- `ui/Tag.jsx` — a kit part: a short status label on a card or row, not a control (a filter chip is `Pill`)

`Insurance/` is `/insurance`, rebuilt on the Showroom kit in UX overhaul plan 44 (the old `pages/Insurance.jsx` is gone; `pages/InsuranceRenders.test.jsx` still imports `./Insurance`, which is this folder's `index.jsx`):
- `index.jsx` — every ship grouped Lifetime insurance, Limited insurance (shortest cover first) and Insurance not known (with a Sync your hangar link), each a compact row (Gavin's call). Insurance `Pill`s keep the old `?lti` values (`lti`, `nonlti`, plus `unknown`); Warbond `Select` `?warbond`; search `?q` over ship, custom name and pledge (Gavin's call); `AccountFilter` `?accts`. Signed out, `RequireAuth signedOut={<InsuranceSignedOut />}`
- `insuranceList.js` — pure rules: rows from `insurance_summary` (a row with no ship name is left out and logged), the cover in words ("Lifetime", "120 months", "Not known"), cost ("$195", "Gift" for $0, "Paid in UEC"), dates (ISO and RSI "December 15, 2015" both read "15 Dec 2015"), filters and groups. The old claim-time column is gone: the API never sent `claim_time`
- `InsuranceRow.jsx` — one ship: render on `Stage compact`, name linked to `/ships/:slug` (Gavin's call; a ship with no slug stays plain text and is logged), custom name, pledge, cover, `Tag` Warbond, cost in `PrivacyMask`, pledge date
- Each `insurance_summary` row in `/api/analysis` carries `slug` since plan 44 (`analyzeFleet` in `src/routes/analysis.ts`)

`Insights/` is `/insights`, `/analysis` and `/analysis/history`, one page rebuilt on the Showroom kit in UX overhaul plan 45 (the old `pages/Insights.jsx` and `components/FleetOverviewGrid.jsx` are gone; tests still import `./Insights`, which is this folder's `index.jsx`):
- `index.jsx` — `PageHeader` "Insights" and kit `Tabs` Fleet / AI analysis / History. The tab follows the address (`tabForPath`); switching tab navigates to that address and keeps only `?accts`. Only the open tab renders, so only its requests run. All three routes use `RequireAuth signedOut={<InsightsSignedOut />}`
- `FleetInsights.jsx` — the Fleet tab: `AccountFilter`, `KeyNumbers` (`overviewNumbers` from `Dashboard/hangarOverview`), sizes and roles as `ShareBars` (one colour, the share in words; Gavin's call over recoloured recharts), each role a `Disclosure` listing its ships, roles the fleet lacks (priority as a `Tag`, suggested ships linked to `/ships/:slug`), ships that do the same job (`Disclosure`, each ship to `/loadout/:slug?fleet_id=`), insurance counts and ships over $200 without lifetime insurance, with a link to `/insurance`. Fleet value stays on My hangar
- `pages/Analysis.jsx` — the AI analysis tab: `Segmented` Analysis / Chat about my fleet, provider (only when 2+ have a key), model `Select` + refresh, `TextArea` for context (1,000 characters), Generate analysis, the latest analysis as `ui/Markdown` (hidden in privacy mode). No key: an `EmptyState` linking to `/settings`
- `pages/AnalysisHistory.jsx` — the History tab: each saved analysis a `Disclosure` (`?id=N` opens it); delete asks first (`Insights/ConfirmDelete.jsx`, kit Dialog)
- `pages/FleetChat.jsx` — rebuilt on the kit too (Gavin's call): chat list with Rename and Delete buttons always visible (delete asks first), the thread with replies in `ui/Markdown` (item links still open `/loot/:uuid/detail`), the account scope, and a `TextArea` message box (Enter sends, Shift+Enter is a new line)
- `insightsFacts.js` — pure rules: tab ↔ address, roles with ships (copies folded "× 2", Transporter joins Transport), gaps high → low, overlaps, insurance counts, the facts line ("Claude, Model B, 32 ships, 20 Dec 2026")
- `ui/TextArea.jsx` (labelled box with a character count when `maxLength` is set) and `ui/Markdown.jsx` (sanitised markdown in the Showroom colours via the typography plugin; links open in a new tab) are kit parts added in plan 45. The old `.prose-fleet` CSS is gone

`Import/` is `/sync-import` (Sync and import), rebuilt on the Showroom kit in UX overhaul plan 46. The sync logic stays in `hooks/useHangarSync.js`; signed out, `RequireAuth signedOut={<SyncImportSignedOut />}`:
- `index.jsx` — the page: Your hangar (last sync first, then Sync now: the plan's north star), Character backups, the HangarXplor import, Get the extension and Delete your synced data. Sync now opens a kit Dialog of `Checkbox`es (what to sync); delete asks first in a Dialog listing what goes
- `SyncDataSection.jsx` — "Last synced 20 Dec 2026, 11:00 pm (5 days ago)" or "You haven’t synced your hangar yet.", what SC Bridge holds in one sentence, and with 2+ RSI accounts (and the `multiAccount` flag) each account's own sync in a `DataTable`. The old stat cards are gone (Gavin's call; "Last sync" read "1 active")
- `SyncSection.jsx` — what the extension is doing: looking, not found (the install links straight away and Check again; Gavin's call), Sync now with the version found, reading or saving (with Open your RSI hangar after 8 s), finished, failed with Try again
- `ExtensionSection.jsx` — `BROWSERS` and `ExtensionLinks` (store link and ZIP for Chrome, Firefox and Edge), and the closed "Get the extension" `Disclosure` shown once the extension is found. Opera is gone (Gavin's call): the sync release has no Opera ZIP since v0.7.0, so its link 404'd
- `CharacterBackup.jsx`, `CharacterCard.jsx` — saved .chf files with Download and Delete (asks first, `Insights/ConfirmDelete`); the add form uses `TextField`, `ui/FileDrop` and `components/AvatarCropDialog` (shared with the Account page)
- `LegacyImport.jsx` — the HangarXplor import in a `Disclosure`: the file is read in the browser (FileReader) and its counts shown before it replaces the fleet
- `SyncMappingDialog.jsx` — which RSI account a sync belongs to, on the kit Dialog
- `syncFacts.js` — pure rules: dates, the last sync line, the summary sentence, file sizes, the HangarXplor preview
- `ui/FileDrop.jsx` — a kit part added in plan 46: a labelled file picker (the native input behind a "Choose a file" button) that also takes a dropped file

`LocalizationBuilder/` is `/localization`, rebuilt on the Showroom kit in UX overhaul plan 47 (the old stat cards, pill nav and `CommunityPacksSection.jsx` are gone). Signed out, `RequireAuth signedOut={<LocalizationSignedOut />}`:
- `index.jsx` — state, saving and the account filter (unchanged logic: one account edits its order, several show the combined order read-only). `PageHeader`, then `YourFile`, the `WhatsChangedBanner`, `AccountFilter` and kit `Tabs` kept in `?section` (fleet default with no param, labels, enhancements, packs, keys, preview). A sticky "Save changes" bar shows while there are unsaved changes; messages stay 6 s
- `YourFile.jsx` — the top panel (Gavin's call): what the downloaded global.ini will hold, in words ("6 ships in your order at the ASOP terminal", "Labels on ship components, FPS weapons", each enhancement, packs), with Download global.ini and Save changes always beside it. Nothing on: says so and Download is off
- `OrderList.jsx` — a list the player puts in order, used for the ship order and a label's facts: drag by the grip (`useDragReorder.js`), Move up / Move down buttons, and a Remove (or Leave out) button always shown, not only on hover (Gavin's call)
- `FleetOrderSection.jsx` (ASOP toggle, order, add from fleet in a `Disclosure`, search every ship), `ItemLabelsSection.jsx` + `CategoryFieldConfig.jsx` (a `Toggle` per kind of item, the in-game preview, `Segmented` before/after the name), `EnhancementsSection.jsx` (list in `constants.js` `ENHANCEMENTS`), `CommunityPacksTab.jsx` (packs with `Toggle`s, a pack per kind of string in a `Disclosure`, the request form; no packs: "No community packs yet", the old "planned packs" list is gone, Gavin's call), `KeyBrowserSection.jsx` (search, `Pagination`, edit in a `TextArea`, import a .ini with `ui/FileDrop`, clear all behind a Dialog), `PreviewDownloadSection.jsx` (`KeyNumbers`, your changes, how to install), `WhatsChangedBanner.jsx` (a `Disclosure` with `Segmented` Changed/Added/Removed)
- `localizationFacts.js` — pure rules: the file summary, `hasAnythingOn`, `moveItem`, ships to add (one per kind; an entry with no ship is left out and logged), ship search, the key browser's range line, the diff counts
- `lib/readText.js` — a file's text through FileReader, shared by the HangarXplor import and the key browser's .ini import

`PublicFleet/` is `/u/:handle/fleet`, a player's shared fleet, rebuilt on the Showroom kit in UX overhaul plan 48 (the old `pages/PublicFleet.jsx` card grid is gone; `pages/PublicFleet.test.jsx` still imports `./PublicFleet`, which is this folder's `index.jsx`). The route is outside the app shell and its page frame:
- `index.jsx` — a slim brand bar (SC Bridge home link; Sign in and Create an account, or Open your fleet when signed in; Gavin's call), `PageHeader` "{handle}'s fleet", kit `Segmented` "Show the fleet as" Line-up / List in `?view` (the line-up when any ship has a side view, else the list; Gavin's call). The line-up is `FleetTable/FleetLineup` (it takes a `label`, default "Your fleet to scale"). A 404 says "This fleet is private" whether sharing is off or the handle is unknown (one message, Gavin's call); a failed request is `ErrorState` "Unable to load fleet" with Try again
- `PublicShipRow.jsx` — one ship in the list: picture, name linked to `/ships/:slug`, maker, the owner's name for it, size, role, status, insurance, paint. Never a price or value
- `publicFleetFacts.js` — pure rules: ships with no name or slug are left out and logged, the view, the count, the facts
- `/api/u/:handle/fleet` ships carry `length` and `side_render` since plan 48 (`src/lib/publicFleet.ts`, the same `sideRenderCols` / `stockViewJoin` as `/api/vehicles`). The answer is cached in KV as `public-fleet:<handle>` for 24 h, so an older cached answer has no side views until it expires or is purged; the page then opens on the list

`Orgs/` (`/orgs`) and `OrgProfile/` (`/orgs/:slug`) are rebuilt on the Showroom kit in UX overhaul plan 49 (the old `pages/Orgs.jsx` and `pages/OrgProfile.jsx` are gone; `/orgs/:slug/settings` is plan 50, Org Ops plan 51). Signed out, both routes use `RequireAuth signedOut={<OrgsSignedOut />}`:
- `Orgs/index.jsx` — the player's orgs: name linked to the profile, role, "Verified on RSI" and "Primary org" as `Tag`s, members and kind of org, RSI page, and a "Make primary" button (the old star). No orgs: "You're not in an org yet" with Sync your RSI profile (`/account`)
- `Orgs/CreateOrgDialog.jsx` — the verify-then-create flow on the kit Dialog (sheet on phones): RSI SID → Make a key → paste it in the charter → Check the charter → the new org's page. Same API calls as before (`generateOrgVerification`, `checkOrgVerification`, `useOrgVerificationStatus`)
- `OrgProfile/index.jsx` — `Breadcrumb`, banner, logo, `PageHeader` (Org settings for owner/admin), the member line, the org's links, then kit `Tabs` in `?tab` (fleet default with no param, ops behind `features.ops`, members, analysis, about; About only with RSI text or for the owner). The Ops tab renders `OrgOps/` unchanged. A 404 says "No such org" (not a member or no such org, one message); other failures are `ErrorState` with Try again
- `OrgProfile/OrgFleet.jsx` — the combined fleet as `FleetTable/FleetLineup` (label "{org}'s fleet to scale") or a list, kit `Segmented` in `?view` (the line-up when any ship has a side view; Gavin's call). The list folds copies of a ship into one row ("Carrack × 2", who flies them, ready for ops, and who can see them for owner/admin), each linked to `/ships/:slug`. Never a price
- `OrgProfile/OrgAnalysis.jsx` — the Insights Fleet tab's reading over the org's fleet (`KeyNumbers`, `ShareBars`, gaps, overlaps linked to `/ships/:slug`, not a member's loadout). `OrgMembers.jsx` — owners, admins, then members. `OrgAbout.jsx` — RSI facts and history/manifesto/charter in `Disclosure`s through `ui/RichText`
- `OrgProfile/orgProfileFacts.js` — pure rules for both pages: dates ("14 Mar 2026"), links, tabs, folding, members, the SID clean-up
- `ui/RichText.jsx` — a kit part added in plan 49: HTML from another site (DOMPurify, links to a new tab) in the prose styles `ui/prose.js` shares with `ui/Markdown`
- `/api/orgs/:slug/fleet` rows carry `length` and `side_render` since plan 49 (`src/routes/orgs.ts`, the same `sideRenderCols` / `stockViewJoin` as `/api/vehicles`; not KV cached). The plan's "Fleet chat on the org profile" was left out: there is no org chat in the app or the API (Gavin's call)

`OrgSettings/` is `/orgs/:slug/settings`, rebuilt on the Showroom kit in UX overhaul plan 50 (the old `pages/OrgSettings.jsx` is gone). Signed out, `RequireAuth signedOut={<OrgSettingsSignedOut />}`:
- `index.jsx` — one page, three sections (Gavin's call): Description and links (kit `TextArea` with a 500-character count, a `TextField` per link; Save changes stays off until something changes; a link that does not start with http(s) is named in words under its box and not sent; the save is confirmed in a status message), Sync from RSI (owner, org with an RSI SID; last sync time, and "You can sync again after …" during the one-hour cooldown) and Delete the org (owner). An admin sees only the details. A member gets "Only the org's owner and admins can change its settings". A 404 says "No such org"; other failures are `ErrorState` with Try again
- `DeleteOrgDialog.jsx` — "Delete this org" opens the kit Dialog (sheet on phones; Gavin's call): what goes (the org, its members list and its ops; members keep their ships), and Delete stays off until the org's name is typed. Then `/orgs`
- `orgSettingsFacts.js` — pure rules: form in and out (an emptied box sends null and clears the link), link errors, the sync cooldown (D1 time is UTC)
- `deleteOrg` in `hooks/useAPI.js` sends an empty JSON body since plan 50: the `/api/*` guard (`src/index.ts`) refuses a DELETE without Content-Length (411), and a browser sends none for a body-less DELETE, so deleting an org failed before. Several other DELETE helpers in `useAPI.js` still send no body

`OrgOps/` is org ops, rebuilt on the Showroom kit in UX overhaul plan 51, all behind the `ops` flag (the old `pages/JoinOp.jsx` and `components/RatingModal.jsx` are gone). The op actions are helpers in `hooks/useAPI.js` (`joinOp`, `leaveOp`, `setOpStatus`, `completeOp`, `logOpEarning`, `markOpPaid`, `shareOpLink`, `rateOpCrew`, `createOp`, `joinOpByCode`); each sends a JSON body, so the PATCHes no longer get 411 (Mark paid always failed before):
- `index.jsx` — the org profile's Ops tab: kit `Segmented` "Show ops" in `?opStatus` (planning, active, completed), ops as a `LinkList` to `/orgs/:slug/ops/:id` with the status in words ("Under way", "Finished"), and "New op"
- `CreateOp.jsx` — the New op form: name, kind of op (`Select` from `/ops/types`), plan, and "Make a join link now" (Gavin's call), which calls `shareOpLink` straight after. The old Org / Private / Public choice is gone: the API never took it
- `OpDetail.jsx` — `/orgs/:slug/ops/:opId`: `Breadcrumb`, the op, the actions the player may take (join, start, finish and split the pay, share or renew the join link, leave, cancel; share, renew and cancel ask first in a Dialog), a status or alert message for each, the join link panel for those who manage it, Crew, Ships (linked to `/ships/:slug`), The take (log what you made) and Pay (Mark paid). The old page crashed on every load: a `useState` after its early returns. Signed out, `RequireFeature` then `RequireAuth signedOut={<OpSignedOut />}`
- `RateCrewDialog.jsx` — rate a crewmate on a finished op: a kit `Segmented` 1 to 5 for each of four things (Gavin's call) and a comment
- `JoinOp.jsx` — `/join/:code`: the op and Join the op (one step, then the op page). Signed out, Sign in passes `state.from`, so sign-in comes back to the link (Gavin's call; since plan 55 every sign-in method does). 404 and 410 say the link doesn't work or has run out. Joining by link also makes the player a member of the org (`src/routes/ops.ts`), and the page says so
- `opFacts.js` — pure rules: status words, what a player may do (`opPermissions`), crew, ships, take, pay, times, the join link and its expiry
- `ui/LinkButton.jsx` takes `state` since plan 51 (for sign-in links that come back)

`Settings/` is `/settings`, rebuilt on the Showroom kit in UX overhaul plan 52 (the old `pages/Settings.jsx` is gone; `pages/Settings.previewChannel.test.jsx` still imports `./Settings`, which is this folder's `index.jsx`). Signed out, `RequireAuth signedOut={<SettingsSignedOut />}` says what Settings holds and offers sign in (Gavin's call: no settings without an account). Every change applies as it is picked:
- `index.jsx` — Preview Channel (only while `lib/previewChannel` offers a preview, or the player is stranded on one that ended; switching reloads the page), Display (font as `ui/RadioList` with a sample line in each font; `useFontPreference` sets `--font-body` at once), Privacy (off, hidden, stealth; stealth shows a kit `Slider` 1–90% and "A $1,000 ship shows as $100."), Time zone (kit `Select` grouped by region, Gavin's call, plus "Use this device's zone" and the time there now)
- `AiKeys.jsx` — a key per provider (Claude, ChatGPT, Gemini as a `Segmented`), saved or not in words, the mask in `data-code`, Save / Test / Remove the key (remove asks first in a Dialog). The model lists are gone (Gavin's call: they went stale; the AI analysis page fetches the live list)
- `Section.jsx` — one titled panel; `settingsFacts.js` — pure rules (fonts, privacy choices, zone groups and names, the time in a zone)
- `ui/RadioList.jsx` — a kit part added in plan 52: native radios in a fieldset, each a card with a label, a description and an optional preview line (a null value is sent as '')

`Account/` is `/account`, rebuilt on the Showroom kit in UX overhaul plans 53 (Profile, RSI profile, RSI accounts, Linked accounts, Data and privacy) and 54 (Password, Two-factor, Passkeys, Sessions). The old `*Section.jsx` files (except `RsiAccountsSection`) and `components/RsiOrgChip.jsx` are gone. Signed out, `RequireAuth signedOut={<AccountSignedOut />}`:
- `index.jsx` — `PageHeader` (email; an Admin / Super admin `Tag`), kit `Tabs` with nine tabs (Gavin's call), each its own address `?tab=` (profile default with no param, rsi, rsi-accounts behind `multiAccount`, linked, password, two-factor, passkeys, sessions, data). Old `/account#section-…` links open the matching tab; `?emailChanged=true` shows the confirmation on Profile and is dropped from the address. It loads the sign-in methods (`/api/account/providers`) for Linked accounts, Password and Two-factor.
- `ProfileTab.jsx` — Picture (default, Gravatar, RSI, upload with `ui/FileDrop`, "Never use my Gravatar"), Your name, Email (a confirmation link to the new address)
- `RsiProfileTab.jsx` — the verified profile (handle linked to RSI, orgs, last sync, Sync from RSI, then the RSI picture or Gravatar choice), or the verify steps: make a key, copy it, paste it in the RSI Short Bio, Check my bio. Unlinked players also get a link to Sync and import for the extension. The old page opened RSI in a new tab on its own; now step 2 links to it
- `RsiAccountsSection.jsx` — rebuilt in place (its test is unchanged): name, Primary / Imported / Not verified `Tag`s, colour swatches (44 px targets), Set as primary, Rename, Delete (asks first in a kit Dialog)
- `LinkedAccountsTab.jsx` — the sign-in methods; Unlink asks first in a Dialog; the last method can't go; Link another returns to `?tab=linked`
- `DataPrivacyTab.jsx` — Download or email your data; Delete my account opens `DeleteAccountDialog` (Gavin's call): what goes (`DELETED_WITH_ACCOUNT`), and the button stays off until DELETE is typed
- `accountFacts.js` (pure rules: tabs, address, RSI state and facts, dates, sign-in methods), `accountApi.js` (the requests; avatar DELETE and the verify check send a JSON body, so the 411 guard no longer refuses them: "Use the default picture" failed before), `accountParts.jsx` (`Message`)
- `PasswordTab.jsx` — change the password, or set one for a player who signs in only with Discord, Google, GitHub or Twitch (`/api/account/set-password`)
- `TwoFactorTab.jsx` — turn two-factor on (password, then scan the QR or type the key, save the backup codes, enter a 6-digit code) or off (password). No password: a button to the Password tab. Refreshes the session after a change
- `PasskeysTab.jsx` — add (optional name), rename, remove (asks first in a Dialog, Gavin's call); a failed list is `ErrorState` with Try again
- `SessionsTab.jsx` — signed-in devices, this one first ("Chrome on Windows", "Safari on iOS"); Sign out of another device is one click; this device and Sign out everywhere ask first in a Dialog, then go to `/login`. Failures are shown, not swallowed (Gavin's call)
- `securityFacts.js` — pure rules: password checks (same rules as before), device names (iPhones were labelled macOS before), live sessions, the TOTP key, passkey names
- Better Auth's client answers `{ data, error }` rather than throwing: `authCall` in `accountApi.js` turns `error` into a thrown Error. The old page ignored it, so a wrong current password said "Password changed"
- Panels reuse `pages/Settings/Section.jsx`

`SignIn/` holds the sign-in and account flows, rebuilt on the Showroom kit in UX overhaul plan 55 (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/2fa`, `/verify-email`, `/accept-invitation`; the old `pages/Login.jsx` etc. and `components/SocialLoginButtons.jsx` are gone). The routes are outside the app shell:
- `AuthLayout.jsx` — the frame: SC Bridge home link, one card with `PageHeader`, a footer line; sets the tab title. Also `Notice` (an alert or status line), `linkClass` and `lineLinkClass` (a 44 px link on its own line)
- `Login.jsx` — email and password, then "Other ways to sign in": `ProviderButtons`, passkey, and "Email me a sign-in link" in a `Disclosure`. An unconfirmed email (`EMAIL_NOT_VERIFIED`) shows "Send the confirmation link again" (Gavin's call). Create an account passes the router state on
- `Register.jsx` — name, email, password (rules from `Account/securityFacts` `checkNewPassword`), terms `Checkbox`; `signUp.email` gets `callbackURL`, so the confirmation link comes back to where the player started; then `/verify-email` with the email as state
- `ProviderButtons.jsx` — Google, GitHub, Discord, Twitch as kit buttons with the logo in the text colour (Gavin's call: no brand colours); the visible text is the provider, the accessible name "Sign in with Google". Better Auth answers `{ error }` without throwing; it is shown now (the old buttons ignored it)
- `ForgotPassword.jsx`, `ResetPassword.jsx` (no token or `?error=INVALID_TOKEN` → ask for a new link; success → `/login` after 3 s), `TwoFactorVerify.jsx` (6-digit code or a backup code), `VerifyEmail.jsx` (resend shows its failure; it used to say nothing), `AcceptInvitation.jsx` (signed out: Sign in and Create an account come back here; a thrown request gets `ErrorState` with Try again)
- `authFacts.js` — pure rules. `returnTo(state)` is the full address the player came from (path, query, hash; only this site, never a sign-in page). Every sign-in method returns there (Gavin's call): email, passkey, email link (`callbackURL`), providers (`callbackURL`) and two-factor, which reloads the page, so Login keeps the address in sessionStorage `signInReturnTo` (`rememberReturn` / `takeReturn`). Before plan 55 only email and passkey came back, without the query. `authErrorText` turns Better Auth codes into sentences (rate limiting by status 429); an unknown code gets the page's own fallback, never the raw message

`Site/` holds the footer's pages and the not-found page, rebuilt on the Showroom kit in UX overhaul plan 56 (the old `pages/About.jsx`, `Changelog.jsx`, `Privacy.jsx`, `Terms.jsx`, `CodeSigning.jsx` and `NotFound.jsx` are gone). All six sit inside the app shell with no area bar: Privacy, Terms and Code signing used to open without it (Gavin's call):
- `SiteDoc.jsx` — the long-page frame: `PageHeader`, then running text at 16 px in a `MEASURE` column (`max-w-[55ch]`, about 75 characters; `max-w-prose` held about 89 in the body font). Also `DocSection`, `TermList` (term, optional note, explanation), `StepList`, `Trademark`, `SupportEmail`, `docLink`, `useDocTitle`
- `About.jsx` (same words and pictures, Gavin's call; the dogs' pink and amber badges are kit `Tag`s), `Changelog.jsx` (a section per day, the kind as a `Tag`; loading, empty and error with retry), `Privacy.jsx`, `Terms.jsx`, `CodeSigning.jsx` (the team as a `DataTable`) — the policy words are unchanged
- `NotFound.jsx` — inside the shell (Gavin's call) with the address asked for, `PageSearch` and the five areas as a `LinkList` (flagged pages only while their flag is on).
- `siteFacts.js` — pure rules: changelog dates read as calendar dates, untitled entries left out and logged. `pages/changelogHelpers.js` (grouping, category words) stays where its test imports it
- `shell/SiteSearch.jsx` exports `PageSearch`, the top-bar search at every width (both are `SearchBox`)

`Admin/` is `/admin/*` and `/users`, rebuilt on the Showroom kit in UX overhaul plan 57 (the old `pages/UserManagement.jsx`, `components/ConfirmDialog.jsx` and `components/PanelSection.jsx` are gone). Both routes are `RequireAuth signedOut={<AdminSignedOut />}` then `RequireRole` admin / super_admin:
- `index.jsx` — `PageHeader` "Admin" and kit `Tabs` by address (`tabForPath`): Overview `/admin`, Versions, Data, Sync, Cache, Packs, Users `/admin/users`. `/users` opens the Users tab too (Gavin's call: one Users place; stop impersonating still goes to `/users`). Only the open tab renders
- `Overview.jsx` (a `LinkList` of the six sections), `Versions.jsx` (default version and clearing a preview channel's data), `Sync.jsx` (RSI and UEX syncs, the full sync, recent syncs as a `DataTable`), `Cache.jsx` (purge by prefix; its test is unchanged), `Packs.jsx` (refresh the localization base file, upload a pack with `ui/FileDrop` or pasted lines, edit, turn on or off, delete)
- `Data.jsx` holds `ConceptShip.jsx` (add a concept ship; the slug follows name and maker until edited), `ImageCaptures.jsx` (pictures the hangar sync captured: kind `Pill`s, match, promote, ignore; a larger view in a Dialog), `MatchDialog.jsx` (search paints, FPS gear and components to link a capture) and `ItemMedia.jsx` (the item picture library and the titles missing a picture)
- `Users.jsx` — `Accounts.jsx` (every account: search, role filter, role change, ban, delete, sign in as; your own and deleted accounts are locked) then invite links
- Every destructive or costly action asks first in `ConfirmAction.jsx` (kit Dialog, sheet on phones) naming what it affects (Gavin's call): default version, clearing preview data, the full sync, purges, promote, ignore, removing an item picture, deleting a pack, role change, ban, delete, sign in as, making an invite link. The old page used `window.confirm` for item pictures and two-click buttons on Versions
- `adminApi.js` — `adminRequest` sends a JSON body (`{}` when none) with every non-GET, so the 411 guard no longer refuses a body-less DELETE, and throws the server's error. Ignoring a capture, removing an item picture and deleting a pack always failed before, and the first two removed the row anyway; now the row stays and the failure is shown (Gavin's call). The pack upload is a text/plain PUT with its own fetch
- `adminFacts.js` — pure rules: tabs ↔ address, dates (D1 times read as UTC), sync summaries, concept slugs, capture facts (same "linked" rule as before), match kinds, roles in words (Player, Admin, Super admin), account filters, the role change sentence

**Light theme** (UX overhaul plan 58). Dark stays the default for a first visit; light only for a player who picks it:
- `index.html`'s boot script and `hooks/useTheme.js` `THEMES` allow `dark` and `light` (a test keeps the two lists equal). Storage missing, unknown or blocked still means dark
- `ThemeProvider` (in `useTheme.js`) wraps `App` once; `useThemeChoice()` reads it. The switch is one entry in the account menu and the phone menu (`useAccountItems` in `shell/AccountMenu.jsx`): "Light theme" while dark, "Dark theme" while light, for signed-out visitors too (saved in this browser only). Signed in, the choice also goes to `PUT /api/settings/preferences` `{ theme }`, and the account's theme wins on the next sign-in
- `useTheme` also sets `<meta name="theme-color">` to the theme's page colour
- Shared pieces moved onto the theme colours and into the style guard: `components/LoadingState` (spinner only; the unused skeleton variant is gone), `ErrorBoundary`, `ItemImage`, `ShipImage`, `RenderViewer` (the large picture view), `ModelViewer`, `AvatarCropDialog` (now the kit Dialog), and `App.jsx`'s new-version toast and impersonation bar. The `.skeleton` shimmer uses `--bg-raised`/`--line`
- The 3D model studio stays dark in both themes (Gavin's call: it is lit for a dark backdrop); `ModelViewer` sets `data-theme="dark"` on its canvas box so its own text stays readable. A light 3D studio is a stated follow-up
- Filter pill counts use `opacity-80`, not `text-ink-muted`: the muted grey on a selected (ink) pill fell below AA in both themes

**Old styling removed** (UX overhaul plan 59, the last plan). Nothing of the pre-Showroom look is left:
- The style guard (`ui/styleGuard.js`) runs over every source file under `frontend/src` (`ui/rebuiltFiles.test.js`), not a list: `rebuilt-files.json` is gone, so a new file is checked as soon as it exists. Tests and `src/test/` are skipped (their fixtures hold the colours they check for). Four files may hold a raw hex colour, each named with its reason in that test: `styles/tokens.css`, `hooks/useTheme.js` (phone bar), `lib/model/studio.js` (3D backdrop), `lib/accounts.js` (account swatches). A comment that says "uppercase" or "#120" trips the guard too: write "capitals" or "issue 120"
- Gone: `shell/LegacyPage.jsx`, `frontend/themes/`, the old `:root` palette in `tokens.css`, the `sc-*` Tailwind colours, the old component classes in `index.css` (`.panel`, `.btn-*`, `.badge-*`, `.stat-*` …), unused animations, and the unused old components (`components/EmptyState`, `ErrorState`, `PageHeader`, `ShipImage`, `ShipDetailPanel` and others; the kit's `ui/` ones are what pages use), `lib/theme.js`, and the old colour tables in `Mining/miningUtils`, `Crafting/craftingUtils`, `lib/missionConstants` and `Loadout/loadoutHelpers`
- Scrollbars, the default focus ring, the skip link and the body background use the theme tokens (Gavin's call)

**Cards in a list line up** (Gavin's rule, after plan 59: a number that moves from card to card "makes and breaks a UX"). Every card in a list shows the same numbers or facts in the same order, in fixed places, and one a card lacks keeps its place and reads "None" (Gavin's call), or says what is not known ("Cost not known") where the value is unknown rather than absent:
- `ui/showroomNumbers.js` `lineUpNumbers(items, { alike, groupOf, max })` fills each card's `numbers` to the list's slots. `alike` puts labels that stand for one another in one slot (a ship's Pledge or In game price); `groupOf` lines up each kind on its own in a list that mixes kinds (Item Finder, blueprints, mining equipment). Builders (`shipNumbers`, `itemNumbers` …) still leave a missing number out; the list lines them up just before rendering
- `ui/Tile` fills its grid cell and keeps its key numbers at its foot on a two-column grid (`KeyNumbers layout="grid"`); `ui/ListRow` makes each number a fixed-width column, right-aligned from sm up (`layout="columns"`). Values use tabular figures
- `ui/lineUpRule.test.js` fails when a page renders `Tile` or `ListRow` without calling `lineUpNumbers`, unless it is named there with its reason (its cards carry no numbers, or it is one entry whose list passes the numbers in)
- Hand-built rows follow the same rule, each with its own test: Insurance (cover, cost, pledge date columns; Warbond sits by the name), Fleet (six facts, "Not known"), Hangar cleanup (pledge card facts grid, buy list price columns), shared fleet and org fleet (lined up with `lineUpNumbers`), and `POI/ItemRows` (shop stock and loot values)

## Cron Jobs (wrangler.toml)

| Schedule | Task |
|----------|------|
| `30 3 * * *` | Session cleanup — expired sessions + verifications |
| `45 3 * * *` | RSI API images — ship + paint images from RSI GraphQL |
| `0 4 * * *` | Fleetyards pledge prices + on-sale flag (`syncPledgePrices`) |
| `0 */2 * * *` | UEX commodity prices (every 2h) — with KV auto-purge |
| `30 5 * * *` | UEX item prices (daily) — with KV auto-purge |
| `15 * * * *` | Localization base auto-ingest (hourly; the only schedule staging also runs) |

A schedule runs only if `[env.production.triggers]` lists its cron string and `runScheduledSync` in `src/index.ts` has a `case` for it; `test/cron-schedules.test.ts` fails when the two lists differ. Ship production status is not on a schedule: it comes from RSI's ship-matrix through `POST /api/admin/rsi/ship-status`, which also runs `syncPledgePrices`. The loaner table (`vehicle_loaners`) is not on a schedule either: it is filled by hand with the tools repo's `fleetyards_loaner_sync.py`.

## Data Sources

| Source | What | When |
|--------|------|------|
| RSI GraphQL API | Ship + paint images from public store API | Nightly (3:45 AM cron) |
| HangarXplor JSON | User fleet: insurance, pledge cost/date | User-triggered import |
| DataCore (`/home/gavin/scbridge/tools/scripts`) | Component stats, FPS gear, loot map, paint metadata, weapon racks, suit lockers, NPC loadouts | One-time extract scripts |
| Game data p4k (`/mnt/e/SC Bridge/Data p4k`) | Raw extracted game files (XML, JSON) per version | Manual p4k extraction |

The game data p4k directory contains extracted Star Citizen game files organized by version
(e.g. `4.0.2-live.9428532`). Use the latest version folder. This is the ground truth for what
exists in-game — always check here before concluding an item doesn't exist.

## Documentation

All project documentation lives in the **private tools repo** at `/home/gavin/scbridge/tools/docs/`.
This includes assessments, research, designs, guides, and the remediation plan. **Do not create docs
in this repo** — create them in the tools repo instead.

| Directory | Contents |
|-----------|----------|
| `docs/assessment/` | Pre-v1.0.0 security & quality audit (2026-03-17, 18-agent audit) |
| `docs/research/` | Research artifacts (p4k data, extraction pipelines, API references, DB comparisons) |
| `docs/design/` | Design documents (KV caching strategy, quantum HUD, delta versioning) |
| `docs/guides/` | Operational guides (production go-live plan, staging test plan) |

## Security Architecture (from pre-v1.0.0 audit)
- **CORS**: Pinned extension ID allowlist (`TRUSTED_EXTENSION_ORIGINS` in `index.ts` + `TRUSTED_EXT_ORIGINS` in `auth.ts`). No wildcard extension origins.
- **Security headers**: CSP, HSTS, X-Frame-Options DENY, X-Content-Type-Options nosniff, Referrer-Policy
- **Auth pipeline**: Session middleware checks user status in DB on every request (mitigates Better Auth 5-min cookie cache). Banned/deleted users are treated as unauthenticated immediately.
- **API token**: `X-API-Key` header only — no query string fallback
- **Body size limit**: 5MB max on `/api/*` via Content-Length check
- **ENCRYPTION_KEY**: Validation failure returns 503 (halts worker)
- **Rate limiting**: Cloudflare WAF rate limiting on `/api/auth/*` endpoints (3 req/10s per IP). In-app memory-based limiting is defense-in-depth only.
- **Account deletion**: Comprehensive — covers all 20+ user tables, scrubs IP addresses from change history, deletes org memberships
- **Org privacy**: All org endpoints (profile, fleet, stats, analysis, members) are members-only. Non-members get 404.
- **Cache keys**: User-supplied slugs sanitized via `cacheSlug()` before interpolation
- **Error responses**: Generic messages to clients, full details in server logs only
- **Input validation**: All mutation endpoints use Zod `validate()` middleware
- **Response contract**: Mutations return `{ ok: true }` or `{ ok: true, message }`. Errors return `{ error }`.

## Key Design Decisions
- **Game version management**: `lootBaseWhere(patchCode?)` replaces the old `LOOT_BASE_WHERE` constant. All loot endpoints accept `?patch=` query param. `GameVersionProvider` context provides `activeCode` to all loot hooks. Admins can set `adminPreviewPatch` in user settings to preview unreleased data (amber badge in sidebar). Public default version is managed via `PUT /api/admin/versions/default`.
- **Insert-then-swap import**: All import tables (fleet, pledges, pledge_items, pledge_upgrades, buybacks) use insert-then-swap: record MAX(id), insert new rows, delete old rows by id <= max. Prevents data loss on transient D1 failures.
- **Helmets merged into Armour (UX)**: The DB `loot_map.category` stays `'helmet'` but `effectiveCategory()` in `lootDisplay.js` maps it to `'armour'`. Helmets are just another armour piece to users (Core, Arms, Legs, Helmet, Backpack, Undersuit). The `fps_helmets` table stays separate in the DB (has `atmosphere_capacity` unique to helmets), but the frontend treats them as armour. Sub-filters let users drill into specific pieces.
- **No UNIQUE on user_fleet**: users can own multiples of the same ship (two PTVs, etc.).
- **RSI sync**: ship image sync is guarded by CF Images check (no-op for all ships). Paint image sync has no CF Images guard — fix before uploading paint CF Images.
- **Paints are many-to-many**: `paint_vehicles` junction table links paints to all compatible vehicles.
- **Insurance is typed**: `insurance_types` lookup table with `duration_months` (LTI, 120-month, etc.)
- **Better Auth org tables use camelCase** in D1: `organizationId`, `userId`, `createdAt`.
- **`createAuth(env)` is cached per isolate** via WeakMap — do not call unconditionally per request.
- **org_visibility values**: `'public' | 'org' | 'officers' | 'private'` (DEFAULT `'private'`). Org profiles, stats, fleet, and analysis are all members-only (non-members get 404). Future RSI verification flow for org ownership claims.
- **Shop location_label**: denormalized TEXT column on `shops` table (not FK). Handles template shops, removed locations like Port Olisar. Set via extraction script.
- **Three-layer shop model (0184-0185)**: `shops` (franchise-at-location, ShopNode UUID) → `terminals` (kiosks, linked by `shop_name_key`) → `terminal_inventory` (items with base + latest prices). Replaces flat `shop_inventory`. `price_observations` (append-only history) and `unlinked_sources` (unknown shops from community sources) created for Phase 2 community pricing. API response shapes unchanged via COALESCE aliasing.
- **Trade commodities**: `trade_commodities.uuid` matches `terminal_inventory.item_uuid` for admin shop terminals. Prices are base defaults — in-game values are dynamic based on supply/demand.
- **stats_json fully eliminated**: All stat data migrated to typed columns. 0075–0092 handled 8 FPS/vehicle tables. 0097–0099 handled remaining 3 tables (mineable_elements, law_infractions, consumables). Zero `stats_json` columns remain in the schema. Extraction scripts output individual columns, not JSON blobs.
- **New FPS tables (0085–0087)**: `fps_melee` (knives), `fps_carryables` (carryable items), `fps_ammo_types` (ammo/magazine types). All version-keyed.
- **New mission/rep tables (0088–0091)**: `missions` (2,559 pu_missions), `reputation_perks`, `reputation_reward_tiers`, `mission_type_givers` (junction). Awaiting extraction scripts for population.
- **Vehicle weapon racks (0112)**: `vehicle_weapon_racks` — per-ship weapon storage from DataCore. Ports classified as rifle (sz 2-4) or pistol (sz 0-1). Vehicle matching via manufacturer code + name pattern.
- **Vehicle suit lockers (0113)**: `vehicle_suit_lockers` — per-ship suit storage from DataCore. Simpler than weapon racks — just entity name, UUID, and vehicle link.
- **NPC loadouts (0114)**: `npc_factions`, `npc_loadouts`, `npc_loadout_items` — 2,636 loadouts across 30 factions from CryXmlB XMLs + DataCore bundles. Items cross-referenced to `loot_map` via `class_name` matching. Denormalized columns: `resolved_name`, `loot_item_id`, `manufacturer_name`, `is_hidden`. `visible_item_count` precomputed on `npc_loadouts`. Extraction scripts: `npc_loadouts/extract.py` (character XMLs) + `npc_loadouts/extract_bundles.py` (DataCore bundles).
- **Loot item locations (0115)**: `loot_item_locations` junction table replaces 4 JSON blob columns (`containers_json`, `shops_json`, `npcs_json`, `contracts_json`) on `loot_map`. 1,088,220 rows. Indexed by `source_type`/`location_key`. POI queries use indexed JOINs instead of `json_each()`. DB size dropped from 92MB→18MB after column removal.
- **NPC perf + denormalize (0117-0119)**: `spawn_locations` column on `loot_item_locations`, `is_hidden` + `visible_item_count` on NPC tables, `resolved_name`/`loot_item_id`/`manufacturer_name` on `npc_loadout_items`.
- **Profile bio verification (0132)**: `profile_verification_pending` table + `verified_at`/`verified_handle` on `user_rsi_profile`. Partial unique index prevents two users verifying same handle. Verification cleared on handle change via RSI sync. 3 endpoints: generate key, check citizen page HTML, status query.
- **Org Ops (0133)**: 7 tables: `op_types`, `org_ops`, `org_op_participants`, `org_op_ships`, `org_op_capital`, `org_op_earnings`, `org_op_payouts`. Lifecycle: planning→active→completed→archived (or cancelled). Payout: ratio × time proration. `is_public` + `join_code` for public ops. `webhook_url` column reserved for future Discord integration. Ships linked to `user_fleet` entries. `opsRoutes()` mounted as sub-router on `orgRoutes` at `/:slug/ops`. `publicOpsRoutes()` mounted at `/api/ops` for join-by-code.
- **Player reputation (0134)**: 4 tables: `rating_categories`, `player_ratings`, `player_reviews`, `rating_audit_log`, `player_reputation` (materialized medians). Semi-anonymous: users see aggregates, admins see everything. Requires verified account + 7-day account age. IP tracked on every rating. Median recalculated on each INSERT.
- **Stable PTU versions (0140)**: PTU/EPTU `game_versions` rows use stable codes without build numbers (e.g., `"4.7.0-ptu"` not `"4.7.0-ptu.11475995"`). Build number tracked in separate `build_number` column. User preferences survive PTU data refreshes. Admin purge endpoint (`DELETE /api/admin/versions/ptu`) wipes all PTU data from ~65 versioned tables and sets `build_number = NULL`; build update endpoint (`PUT /api/admin/versions/ptu/build`) sets the build number. Extraction scripts use `lib/version.py:resolve_version()` to produce stable PTU codes. **`getGameVersions` has no EXISTS check** — it is an unfiltered SELECT and always returned purged rows (an earlier version of this note, and a comment in `admin.ts`, both claimed otherwise; the check never existed, which is why Settings offered a stale `4.8.0-ptu` until 2026-09-25). A null `build_number` is the "purged, no data" signal and **filtering is the consumer's job** — see `frontend/src/lib/previewChannel.js`, which drives Settings → Preview Channel and hides a preview that is either purged or no longer ahead of LIVE.
- **KV caching**: `SC_BRIDGE_CACHE` KV namespace. `cachedJson()` helper in `src/lib/cache.ts` wraps 25 public endpoints with read-through KV cache. Cache keys: `{domain}:{resource}:{versionId}[:{qualifier}]`. User-supplied slugs sanitized via `cacheSlug()` to prevent namespace collision. 24-hour TTL safety net. Auto-purge on game version change (`PUT /api/admin/versions/default`). Manual purge via `POST /api/admin/cache/purge` (optional `{ prefix }` body). `X-Cache: HIT/MISS` + `X-Cache-Key` headers for observability. User-data endpoints (fleet, settings, collection) are never cached. Design doc at `/home/gavin/scbridge/tools/docs/design/kv-caching-strategy.md`.

## Build & Deploy
```bash
# Type check
npm run typecheck

# Build — root vite build compiles worker + frontend into dist/
# Production deploys read from dist/client/ (via @cloudflare/vite-plugin).
# Staging deploys read from frontend/dist/ (via wrangler.toml [assets] directory).
npm run build

# Deploy PRODUCTION — ALWAYS use --env production
# Running without --env will fail (no top-level bindings — safety net).
source ~/.secrets && cf-scbridge
npx wrangler deploy --env production --config wrangler.toml

# Deploy STAGING — MUST build frontend separately
# wrangler.toml [assets] points to frontend/dist/, NOT dist/client/.
# The root `npm run build` does NOT update frontend/dist/ — you must build it explicitly.
source ~/.secrets && cf-scbridge
cd frontend && npm run build && cd ..
npx wrangler deploy --env staging --config wrangler.toml

# Migrations (production)
source ~/.secrets && cf-scbridge && npx wrangler d1 migrations apply scbridge-production --remote --env production

# Migrations (staging)
source ~/.secrets && cf-scbridge && npx wrangler d1 migrations apply scbridge-staging --remote --env staging
```

## Testing (DO NOT SKIP)

**Tests gate deployment.** CI will NOT deploy if any test fails. Pre-commit hooks run tests locally.
Do not bypass hooks with `--no-verify`. Do not mark tests as skipped to make the suite pass.

### TDD Rules (MANDATORY)

1. **Write the test BEFORE the fix.** If you're fixing a bug, write a test that reproduces it first. Then fix the code. Then verify the test passes. No exceptions.
2. **Run tests BEFORE declaring done.** Every change must be validated with `npx vitest run` (backend, from repo root) and `cd frontend && npx vitest run` (frontend). Both must pass.
3. **Never claim "it works" without test evidence.** If a test doesn't exist for the behavior you changed, you haven't verified it. Write the test.
4. **No data changes without validation.** Before applying SQL to any database, verify: row counts before/after, no duplicate UUIDs, no stale data overwriting newer data.

### Test Infrastructure

| Layer | Command | Tests | What it covers |
|-------|---------|-------|---------------|
| Backend (vitest) | `npx vitest run` | 181 | API endpoints, DB queries, auth, loadout golden data |
| Frontend (vitest) | `cd frontend && npx vitest run` | 46 | Formatters, component rendering, business logic |
| E2E (Playwright) | `npx playwright test` | 30+ | Full page rendering against staging |
| Smoke (Playwright) | `npx playwright test --config playwright.smoke.config.ts` | 13 | Post-deploy staging health |
| Tools (pytest) | `cd /home/gavin/scbridge/tools/scripts && python3 -m pytest tests/ -m "not p4k"` | 132 | Extraction script pure functions, PORT_CATEGORIES ordering |
| Tools golden (pytest) | `python3 -m pytest tests/ -m p4k` | 28 | Ship port/combat stats extraction against real p4k data |

### Pre-commit Hooks

- **Fleet-manager:** husky runs `npm run typecheck && npx vitest run` (~18s)
- **Tools repo:** `.githooks/pre-commit` runs `pytest tests/ -m "not p4k"` (~0.1s)

### CI Pipeline (deploy.yml)

```
test job (MUST pass) → deploy job → smoke-test job (staging only)
```

Tests are NOT advisory. They block deployment. The `continue-on-error` flag was intentionally removed.

Runs for one branch go one at a time, in push order (`concurrency` in `deploy.yml`: group `deploy-<ref>`, `queue: max`, nothing cancelled). A second push waits as `pending` until the first run has finished its test, deploy and smoke test; `main` and `staging` do not wait on each other. `test/deploy-workflow.test.ts` pins the setting. Before it (2026-12-23) two merges to staging a minute apart deployed in parallel and staging kept the older build.

### Adding New Tests

When adding a new feature or fixing a bug:
1. Backend API change → add/update test in `test/*.test.ts`
2. Frontend component change → add/update test in `frontend/src/**/*.test.jsx`
3. Loadout query change → verify `test/loadout.test.ts` still passes (Asgard golden data)
4. Extraction script change → add test in `tools/scripts/tests/`, run golden tests locally before data load

## Environments

### Cloudflare Accounts

SC Bridge is migrating from Gavin's personal NERDZ account to a dedicated team account.

| Account | ID | Purpose |
|---------|-----|---------|
| **NERDZ** (legacy) | `4214879ee537a4840de659aafb7bf201` | Personal projects. SC Bridge resources being migrated off. |
| **SC Bridge** (new) | `92557ddeffaf43d64db74acf783ec49d` | Dedicated SC Bridge team account. |

**Naming convention (new account):** `scbridge-{environment}` — no version suffixes.
- D1: `scbridge-production` / `scbridge-staging`
- R2: `scbridge-avatars-production` / `scbridge-avatars-staging`
- KV: `scbridge-cache`
- Workers: `scbridge` / `scbridge-staging`

**Shell profile switcher:** `cf-scbridge` / `cf-nerdz` / `cf-which` functions in `~/.zshrc`.
Run wrangler from `/tmp` when targeting SC Bridge account (avoids wrangler.toml account_id override).

### Production (NERDZ — current, migrating)
- **Worker:** `sc-bridge` → `scbridge.app`
- **D1:** `sc-companion-v2` (`0f2fd623-0a47-492b-aa43-0773cced850b`)
- **R2:** `sc-bridge-avatars`
- **Deploy trigger:** push to `main`

### Production (SC Bridge — new)
- **D1:** `scbridge-production` (`673a1493-df10-4fe2-bc39-e24b649c538f`)
- **R2:** `scbridge-avatars-production`
- **KV:** `SC_BRIDGE_CACHE` (`608aaea06e2b4177b7e824a05e680ff3`)

### Staging (NERDZ — current, migrating)
- **Worker:** `sc-bridge-staging` → `staging.scbridge.app`
- **D1:** `sc-companion-staging-v2` (`210c084b-6e14-415f-af45-46157e5d53a5`)
- **R2:** `sc-bridge-avatars-staging`
- **Deploy trigger:** push to `staging` branch
- **Crons:** disabled (empty array)
- **RSI sync:** disabled (`RSI_API_ENABLED = "false"`)
- **Note:** Better Auth tables (`user`, `session`, `account`, etc.) were bootstrapped manually on the staging DB since they're created by Better Auth at runtime, not by migration files. If the staging DB is ever recreated, run the bootstrap SQL before applying migrations.

### Staging (SC Bridge — new)
- **D1:** `scbridge-staging` (`21556b70-381e-4805-9ecd-0224ee2334f6`)
- **R2:** `scbridge-avatars-staging`
- **KV:** `SC_BRIDGE_CACHE_STAGING` (`c43dfff89ae445a897916dc8e3fa7967`)

### Staging-Only Deploy Rule (DO NOT BREAK THIS)
When the user says "push to staging", they mean **staging ONLY** — do NOT push to main.
The correct workflow for staging-only deploys:
1. Commit changes on the current branch (main or a feature branch)
2. Push ONLY to the staging branch: `git push origin HEAD:staging`
3. Do NOT run `git push origin main` unless the user explicitly says "push to main" or "push to production"
4. If in doubt, ASK before pushing to main

### Staging Deploy Gotcha
The `@cloudflare/vite-plugin` generates a redirect config at `.wrangler/deploy/config.json` → `dist/sc_bridge/wrangler.json`. This flattened config does NOT support `--env`. Always use `--config wrangler.toml` for staging deploys.

### Branch & Migration Workflow Policy (DO NOT BREAK THIS)

Standing process for every change (adopted 2026-06-30 after repeated prod schema-drift). **Use branches, not worktrees, for normal work.**

1. **Branch** off `main` — one feature/fix per branch.
2. **Open a PR** — review there.
3. **Merge to `staging`** (`git push origin <branch>:staging`) → CI deploys staging + smoke tests. Staging-only; never push `main` unless told.
4. **Apply migrations to staging, then TEST** on staging.scbridge.app.
5. Only after staging passes → **merge to `main`** → CI deploys prod.
6. **Apply migrations to prod and VERIFY they took.**

**Migrations do NOT auto-apply** (there is no runtime self-migrate; `migrate.ts` is Better Auth only). Apply with `wrangler d1 migrations apply <db> --remote --env <env> --config wrangler.toml`.

**The verify step is non-negotiable — the `d1_migrations` tracker can lie.** After a reseed/account-migration it may report a migration "applied" when its DDL never ran (this caused the /fleet 500: `user_fleet_tags` missing while the tracker said done). So:
- `migrations list` showing "No migrations to apply!" is NOT proof.
- Spot-check the real object: `SELECT name FROM sqlite_master WHERE name='<table>'` / `SELECT name FROM pragma_table_info('<table>') WHERE name='<col>'`.
- If missing despite the tracker, apply the DDL directly: `wrangler d1 execute <db> --remote --env <env> --config wrangler.toml --file <migration>.sql` (migrations are `CREATE TABLE IF NOT EXISTS` / safe; ALTER ADD COLUMN is not idempotent — guard it).
- Full alignment audit: diff `sqlite_master` table lists + per-table `pragma_table_info` counts between prod and staging. Prod-only **`_nerdz_id`** is a harmless NERDZ→SC-Bridge migration artifact (not in the canonical schema) — ignore it in diffs.

## Wrangler Config (`wrangler.toml`)
- **Account:** NERDZ (`4214879ee537a4840de659aafb7bf201`) — will be updated to SC Bridge after migration
- **Assets dir:** `./frontend/dist` (with `run_worker_first = true`)

---

## DB Schema Rules (DO NOT BREAK THESE)

Full conventions are in `src/db/CONVENTIONS.md`. The rules below are the critical ones that
have caused bugs before or are easy to get wrong.

### Naming
- Table names: `snake_case`, plural (`vehicles`, `fps_weapons`, `vehicle_components`)
- Namespaces: `vehicle_*` for ship items, `fps_*` for personal gear, `user_*` for user data
- No namespace prefix for core entities (`vehicles`, `paints`, `manufacturers`)
- Functions in `queries.ts`: match the table name — `buildUpsertVehicleComponentStatement` for `vehicle_components`

### Schema
- PK: always `id INTEGER PRIMARY KEY AUTOINCREMENT` — never UUID as PK
- UUIDs: separate `uuid TEXT NOT NULL UNIQUE` column when the row has a game-side UUID
- FKs: `{singular_table}_id INTEGER REFERENCES {table}(id)` — e.g., `manufacturer_id`, `fps_weapon_id`
- Junction tables: `{table1}_{table2}` alphabetically — e.g., `paint_vehicles` (not `vehicle_paints`)
- JSON blobs: `{field}_json TEXT` suffix — e.g., `containers_json`. (`stats_json` fully eliminated in 0092 + 0099)
- Resistance columns: `resist_` prefix — e.g., `resist_physical`, `resist_energy` (REAL 0.0–1.0)
- Booleans: `INTEGER DEFAULT 0` (0 = false, 1 = true)
- Timestamps: `TEXT DEFAULT (datetime('now'))` — ISO 8601

### Migrations
- Files: `src/db/migrations/NNNN_description.sql` — sequential, zero-padded 4-digit
- Apply (prod): `source ~/.secrets && npx wrangler d1 migrations apply sc-companion-v2 --remote`
- Apply (staging): `source ~/.secrets && npx wrangler d1 migrations apply sc-companion-staging-v2 --remote --env staging`
- Never skip numbers. Never rename an applied migration file.
- **Never ALTER a PK or UNIQUE constraint in-place** — create new table, copy data, drop old.
- Index naming: `idx_{table}_{column}` — e.g., `idx_loot_map_type`
- Current last migration: **0185_drop_shop_inventory.sql**

### Out-of-Band Columns
Previously these columns were applied via `wrangler d1 execute` outside migration files.
As of migration `0037_patch_versioning`, all tables were rebuilt and these columns are now
included in migration files. No current out-of-band columns exist.

---

## Image Data Rules (DO NOT BREAK THESE)

Image data is fragile. RSI API sync runs nightly and will silently overwrite if these rules
are violated.

### Priority Order
CF Images > RSI new CDN > RSI old CDN > SC Wiki relative path > NULL

Higher-priority images must **never** be overwritten by lower-priority ones.

### vehicle_images is the source of truth
- Every row in `vehicles` MUST have a corresponding row in `vehicle_images`
- `buildUpdateVehicleImagesStatement` uses INSERT ... ON CONFLICT DO UPDATE — never revert to plain UPDATE
- When migrations insert new vehicles, always follow with INSERT OR IGNORE into `vehicle_images`

### vehicles.image_url* must stay absolute
- SC Wiki provides relative `/media/...` paths — these must NEVER overwrite an absolute `https://` URL
- The CASE expression in `upsertVehicle` and `buildUpsertVehicleStatement` checks `LIKE 'http%'` before replacing
- Never simplify the image COALESCE — `COALESCE(excluded.image_url, vehicles.image_url)` would allow relative paths to overwrite absolute ones

### URL formats
- CF Images: `https://imagedelivery.net/{hash}/{imageId}/public`
- RSI new CDN: `https://robertsspaceindustries.com/i/{hash}/resize(...)/filename.webp`
- RSI old CDN: `https://media.robertsspaceindustries.com/{mediaID}/store_{size}.{ext}`
- SC Wiki relative: `/media/{mediaID}/store_small/{filename}.jpg` — NOT valid as `image_url`

---

## Evidence-First Rule (DO NOT BREAK THIS)

**NEVER make a statement about data without querying the actual data first.**

- Before claiming "X doesn't exist" → `SELECT` it and show the result
- Before claiming "script Y doesn't do Z" → read the code and cite the line number
- Before claiming "the cause is X" → show evidence from DB + code
- No "likely", "probably", or "I think" when facts are queryable
- Present findings like court evidence: source, query, result, conclusion
- If you don't know → say so, then investigate. Do not speculate.

This rule exists because unfounded assumptions wasted time and increased stress during a critical deadline.

---

## Owner Context
- Gavin — Senior QA at Pushpay
- Homelab: TalosOS Kubernetes cluster, Flux GitOps, BJW-S app-template
- GitHub: `SC-Bridge/sc-bridge`
- Has 38 ships including custom-named ones (Jean-Luc = Carrack, James Holden = Idris-P)
