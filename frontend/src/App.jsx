import { Suspense, lazy } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import LoadingState from './components/LoadingState'
import ErrorBoundary from './components/ErrorBoundary'
import RequireAuth from './components/RequireAuth'
import RequireFeature from './components/RequireFeature'
import RequireRole from './components/RequireRole'
import useFontPreference from './hooks/useFontPreference'
import useTheme from './hooks/useTheme'
import { useVersionSkewGuard } from './hooks/useVersionSkewGuard'
import { authClient, useSession } from './lib/auth-client'
import { TimezoneProvider } from './hooks/useTimezone'
import { PrivacyModeProvider } from './hooks/usePrivacyMode'
import AppShell from './shell/AppShell'
import LegacyPage from './shell/LegacyPage'

import Dashboard from './pages/Dashboard'
import Login from './pages/SignIn/Login'
import Register from './pages/SignIn/Register'
import ForgotPassword from './pages/SignIn/ForgotPassword'
import ResetPassword from './pages/SignIn/ResetPassword'

const FleetTable = lazy(() => import('./pages/FleetTable'))
const FleetSignedOut = lazy(() => import('./pages/FleetTable/FleetSignedOut'))
const HangarSignedOut = lazy(() => import('./pages/Hangar/HangarSignedOut'))
const HangarCleanupSignedOut = lazy(() => import('./pages/HangarCleanup/HangarCleanupSignedOut'))
const Hangar = lazy(() => import('./pages/Hangar'))
const Insurance = lazy(() => import('./pages/Insurance'))
const InsuranceSignedOut = lazy(() => import('./pages/Insurance/InsuranceSignedOut'))
const Insights = lazy(() => import('./pages/Insights'))
const InsightsSignedOut = lazy(() => import('./pages/Insights/InsightsSignedOut'))
const Import = lazy(() => import('./pages/Import'))
const SyncImportSignedOut = lazy(() => import('./pages/Import/SyncImportSignedOut'))
const ShipDB = lazy(() => import('./pages/ShipDB'))
const SalvageableRedirect = lazy(() => import('./pages/ShipDB').then((m) => ({ default: m.SalvageableRedirect })))
const ShipDetail = lazy(() => import('./pages/ShipDetail'))
const Settings = lazy(() => import('./pages/Settings'))
const SettingsSignedOut = lazy(() => import('./pages/Settings/SettingsSignedOut'))
const Admin = lazy(() => import('./pages/Admin'))
const UiKit = lazy(() => import('./pages/UiKit'))
const AdminSignedOut = lazy(() => import('./pages/Admin/AdminSignedOut'))
const Account = lazy(() => import('./pages/Account'))
const AccountSignedOut = lazy(() => import('./pages/Account/AccountSignedOut'))
const TwoFactorVerify = lazy(() => import('./pages/SignIn/TwoFactorVerify'))
const VerifyEmail = lazy(() => import('./pages/SignIn/VerifyEmail'))
const Privacy = lazy(() => import('./pages/Site/Privacy'))
const PublicFleet = lazy(() => import('./pages/PublicFleet'))
const Terms = lazy(() => import('./pages/Site/Terms'))
const CodeSigning = lazy(() => import('./pages/Site/CodeSigning'))
const Orgs = lazy(() => import('./pages/Orgs'))
const OrgProfile = lazy(() => import('./pages/OrgProfile'))
const OrgsSignedOut = lazy(() => import('./pages/Orgs/OrgsSignedOut'))
const OrgSettingsSignedOut = lazy(() => import('./pages/OrgSettings/OrgSettingsSignedOut'))
const OrgSettings = lazy(() => import('./pages/OrgSettings'))
const OpDetail = lazy(() => import('./pages/OrgOps/OpDetail'))
const JoinOp = lazy(() => import('./pages/OrgOps/JoinOp'))
const OpSignedOut = lazy(() => import('./pages/OrgOps/OpSignedOut'))
const AcceptInvitation = lazy(() => import('./pages/SignIn/AcceptInvitation'))
const Missions = lazy(() => import('./pages/Missions'))
const LootDB = lazy(() => import('./pages/LootDB'))
const ItemDetail = lazy(() => import('./pages/LootDB/ItemDetail'))
const LootItemRedirect = lazy(() => import('./pages/LootDB/LootItemRedirect'))
const POI = lazy(() => import('./pages/POI'))
const LocationDetail = lazy(() => import('./pages/POI/LocationDetail'))
const LocationChildren = lazy(() => import('./pages/POI/LocationChildren'))
const PaintBrowser = lazy(() => import('./pages/PaintBrowser'))
const PaintDetail = lazy(() => import('./pages/PaintDetail'))
const ArmorSetDetail = lazy(() => import('./pages/ArmorSetDetail'))
const Shops = lazy(() => import('./pages/Shops'))
const Trade = lazy(() => import('./pages/Trade'))
const Mining = lazy(() => import('./pages/Mining'))
const MiningElementDetail = lazy(() => import('./pages/Mining/ElementDetail'))
const MiningLocationDetail = lazy(() => import('./pages/Mining/LocationDetail'))
const MiningEquipmentDetail = lazy(() => import('./pages/Mining/EquipmentDetail'))
const Crafting = lazy(() => import('./pages/Crafting/Blueprints'))
const BlueprintDetail = lazy(() => import('./pages/Crafting/BlueprintDetail'))
const QualitySimPage = lazy(() => import('./pages/Crafting/QualitySimPage'))
const SavedBlueprints = lazy(() => import('./pages/Crafting/SavedBlueprints'))
const MissionDetail = lazy(() => import('./pages/Missions/MissionDetail'))
const FactionDetail = lazy(() => import('./pages/Missions/FactionDetail'))
const Careers = lazy(() => import('./pages/Careers'))
const LawSystem = lazy(() => import('./pages/LawSystem'))
const NPCLoadouts = lazy(() => import('./pages/NPCLoadouts'))
const LocalizationBuilder = lazy(() => import('./pages/LocalizationBuilder'))
const LocalizationSignedOut = lazy(() => import('./pages/LocalizationBuilder/LocalizationSignedOut'))
const Loadout = lazy(() => import('./pages/Loadout'))
const Components = lazy(() => import('./pages/Components'))
const FpsLoadout = lazy(() => import('./pages/FpsLoadout'))
const HangarCleanup = lazy(() => import('./pages/HangarCleanup'))
const About = lazy(() => import('./pages/Site/About'))
const Changelog = lazy(() => import('./pages/Site/Changelog'))
const NotFound = lazy(() => import('./pages/Site/NotFound'))

function VersionSkewToast() {
  const { stale, reloadNow } = useVersionSkewGuard()
  if (!stale) return null

  return (
    <div
      data-testid="skew-toast"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2 bg-sc-panel border border-sc-border rounded-lg shadow-lg text-sm text-gray-200"
    >
      <span>SC Bridge has been updated.</span>
      <button
        onClick={reloadNow}
        className="px-3 py-1 bg-sc-accent/15 hover:bg-sc-accent/25 text-sc-accent rounded text-xs font-display tracking-wide uppercase transition-colors"
      >
        Reload
      </button>
    </div>
  )
}

function ImpersonationBanner() {
  const { data: sessionData } = useSession()
  const isImpersonating = !!sessionData?.session?.impersonatedBy
  if (!isImpersonating) return null

  return (
    <div className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between gap-4 px-4 py-2 bg-amber-500 text-amber-950 text-sm font-medium">
      <span>
        Impersonating: <strong>{sessionData.user.name || sessionData.user.email}</strong>
      </span>
      <button
        onClick={async () => {
          await authClient.admin.stopImpersonating()
          window.location.href = '/users'
        }}
        className="px-3 py-1 bg-amber-950/20 hover:bg-amber-950/30 rounded text-xs font-display tracking-wide uppercase transition-colors"
      >
        Stop Impersonating
      </button>
    </div>
  )
}

export default function App() {
  useFontPreference()
  useTheme()

  return (
    <TimezoneProvider>
    <PrivacyModeProvider>
    <Routes>
      {/* Public auth routes — no sidebar */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/2fa" element={<Suspense fallback={<LoadingState fullScreen />}><TwoFactorVerify /></Suspense>} />
      <Route path="/verify-email" element={<Suspense fallback={<LoadingState fullScreen />}><VerifyEmail /></Suspense>} />
      <Route path="/accept-invitation" element={<Suspense fallback={<LoadingState fullScreen />}><AcceptInvitation /></Suspense>} />
      <Route path="/u/:handle/fleet" element={<Suspense fallback={<LoadingState fullScreen />}><PublicFleet /></Suspense>} />

      {/* App routes — inside the app shell (UX overhaul plan 11). Pages not
          yet rebuilt render in LegacyPage, which keeps today's look. */}
      <Route
        path="*"
        element={
          <>
            <ImpersonationBanner />
            <VersionSkewToast />
            <AppShell>
              <LegacyPage>
                <ErrorBoundary>
                  <Suspense fallback={<LoadingState fullScreen />}>
                    <Routes>
                      {/* Public routes */}
                      <Route path="/" element={<Dashboard />} />

                      {/* Public game data routes */}
                      <Route path="/ships" element={<ShipDB />} />
                      <Route path="/salvageable" element={<SalvageableRedirect />} />
                      <Route path="/ships/:slug" element={<ShipDetail />} />
                      <Route path="/paints" element={<PaintBrowser />} />
                      <Route path="/paints/:slug" element={<PaintDetail />} />
                      <Route path="/loot" element={<LootDB />} />
                      <Route path="/loot/sets/:setSlug" element={<ArmorSetDetail />} />
                      <Route path="/loot/:uuid/detail" element={<ItemDetail />} />
                      <Route path="/loot/:uuid" element={<LootItemRedirect />} />
                      <Route path="/poi" element={<POI />} />
                      <Route path="/poi/at/:parentSlug" element={<LocationChildren />} />
                      <Route path="/poi/:slug" element={<LocationDetail />} />
                      <Route path="/poi/:type/:slug" element={<LocationDetail />} />
                      <Route path="/missions" element={<Missions />} />
                      <Route path="/contracts" element={<Navigate to="/missions" replace />} />
                      <Route path="/shops" element={<Shops />} />
                      <Route path="/trade" element={<Trade />} />
                      <Route path="/mining" element={<Mining />} />
                      <Route path="/mining/element/:id" element={<MiningElementDetail />} />
                      <Route path="/mining/location/:id" element={<MiningLocationDetail />} />
                      <Route path="/mining/:type/:id" element={<MiningEquipmentDetail />} />
                      <Route path="/crafting" element={<Suspense fallback={<LoadingState fullScreen />}><Crafting /></Suspense>} />
                      <Route path="/crafting/sim" element={<Suspense fallback={<LoadingState fullScreen />}><QualitySimPage /></Suspense>} />
                      <Route path="/crafting/saved" element={<Suspense fallback={<LoadingState fullScreen />}><SavedBlueprints /></Suspense>} />
                      <Route path="/missions/faction/:slug" element={<Suspense fallback={<LoadingState fullScreen />}><FactionDetail /></Suspense>} />
                      <Route path="/missions/:key" element={<Suspense fallback={<LoadingState fullScreen />}><MissionDetail /></Suspense>} />
                      <Route path="/crafting/:id" element={<Suspense fallback={<LoadingState fullScreen />}><BlueprintDetail /></Suspense>} />
                      <Route path="/careers" element={<Careers />} />
                      <Route path="/law" element={<LawSystem />} />
                      <Route path="/npc-loadouts" element={<NPCLoadouts />} />
                      <Route path="/components" element={<Navigate to="/components/weapons" replace />} />
                      <Route path="/components/:type" element={<Suspense fallback={<LoadingState fullScreen />}><Components /></Suspense>} />
                      <Route path="/about" element={<Suspense fallback={<LoadingState fullScreen />}><About /></Suspense>} />
                      <Route path="/changelog" element={<Suspense fallback={<LoadingState fullScreen />}><Changelog /></Suspense>} />
                      <Route path="/privacy" element={<Suspense fallback={<LoadingState fullScreen />}><Privacy /></Suspense>} />
                      <Route path="/terms" element={<Suspense fallback={<LoadingState fullScreen />}><Terms /></Suspense>} />
                      <Route path="/code-signing" element={<Suspense fallback={<LoadingState fullScreen />}><CodeSigning /></Suspense>} />
                      <Route path="/loadout/:slug" element={<RequireAuth><Suspense fallback={<LoadingState fullScreen />}><Loadout /></Suspense></RequireAuth>} />
                      <Route path="/fps-loadout" element={<RequireAuth><RequireFeature flag="fpsLoadout"><Suspense fallback={<LoadingState fullScreen />}><FpsLoadout /></Suspense></RequireFeature></RequireAuth>} />
                      <Route path="/fleet" element={<RequireAuth signedOut={<FleetSignedOut />}><FleetTable /></RequireAuth>} />
                      <Route path="/hangar" element={<RequireAuth signedOut={<HangarSignedOut />}><Suspense fallback={<LoadingState fullScreen />}><Hangar /></Suspense></RequireAuth>} />
                      <Route path="/hangar-cleanup" element={<RequireFeature flag="hangarCleanup"><RequireAuth signedOut={<HangarCleanupSignedOut />}><Suspense fallback={<LoadingState fullScreen />}><HangarCleanup /></Suspense></RequireAuth></RequireFeature>} />
                      <Route path="/insurance" element={<RequireAuth signedOut={<InsuranceSignedOut />}><Suspense fallback={<LoadingState fullScreen />}><Insurance /></Suspense></RequireAuth>} />
                      <Route path="/insights" element={<RequireAuth signedOut={<InsightsSignedOut />}><Suspense fallback={<LoadingState fullScreen />}><Insights /></Suspense></RequireAuth>} />
                      <Route path="/analysis" element={<RequireAuth signedOut={<InsightsSignedOut />}><Suspense fallback={<LoadingState fullScreen />}><Insights /></Suspense></RequireAuth>} />
                      <Route path="/analysis/history" element={<RequireAuth signedOut={<InsightsSignedOut />}><Suspense fallback={<LoadingState fullScreen />}><Insights /></Suspense></RequireAuth>} />
                      <Route path="/sync-import" element={<RequireAuth signedOut={<SyncImportSignedOut />}><Suspense fallback={<LoadingState fullScreen />}><Import /></Suspense></RequireAuth>} />
                      <Route path="/localization" element={<RequireAuth signedOut={<LocalizationSignedOut />}><Suspense fallback={<LoadingState fullScreen />}><LocalizationBuilder /></Suspense></RequireAuth>} />
                      <Route path="/settings" element={<RequireAuth signedOut={<SettingsSignedOut />}><Settings /></RequireAuth>} />
                      <Route path="/account" element={<RequireAuth signedOut={<AccountSignedOut />}><Account /></RequireAuth>} />
                      <Route path="/admin/*" element={<RequireAuth signedOut={<AdminSignedOut />}><RequireRole roles={["admin", "super_admin"]}><Admin /></RequireRole></RequireAuth>} />
                      <Route path="/ui-kit" element={<RequireAuth><RequireRole roles={["admin", "super_admin"]}><UiKit /></RequireRole></RequireAuth>} />
                      <Route path="/users" element={<RequireAuth signedOut={<AdminSignedOut />}><RequireRole roles={["admin", "super_admin"]}><Admin /></RequireRole></RequireAuth>} />
                      <Route path="/orgs" element={<RequireAuth signedOut={<OrgsSignedOut />}><Orgs /></RequireAuth>} />
                      <Route path="/orgs/:slug" element={<RequireAuth signedOut={<OrgsSignedOut />}><OrgProfile /></RequireAuth>} />
                      <Route path="/orgs/:slug/settings" element={<RequireAuth signedOut={<OrgSettingsSignedOut />}><OrgSettings /></RequireAuth>} />
                      <Route path="/orgs/:slug/ops/:opId" element={<RequireFeature flag="ops"><RequireAuth signedOut={<OpSignedOut />}><OpDetail /></RequireAuth></RequireFeature>} />
                      <Route path="/join/:code" element={<RequireFeature flag="ops"><JoinOp /></RequireFeature>} />
                      <Route path="*" element={<NotFound />} />
                    </Routes>
                  </Suspense>
                </ErrorBoundary>
              </LegacyPage>
            </AppShell>
          </>
        }
      />
    </Routes>
    </PrivacyModeProvider>
    </TimezoneProvider>
  )
}
