import { useLocation, useNavigate } from 'react-router-dom'
import PageHeader from '../../ui/PageHeader'
import Tabs from '../../ui/Tabs'
import AdminOverview from './Overview'
import AdminVersions from './Versions'
import AdminData from './Data'
import AdminSync from './Sync'
import AdminCache from './Cache'
import AdminPacks from './Packs'
import AdminUsers from './Users'
import { ADMIN_TABS, tabForPath, pathForTab } from './adminFacts'

const CONTENT = {
  overview: <AdminOverview />,
  versions: <AdminVersions />,
  data: <AdminData />,
  sync: <AdminSync />,
  cache: <AdminCache />,
  packs: <AdminPacks />,
  users: <AdminUsers />,
}

// Admin (UX overhaul plan 57): one page, a tab per section, each keeping its
// own address (/admin, /admin/versions … /admin/users). /users, the old
// account list, opens the Users tab. Only the open tab renders, so only its
// requests run.
export default function Admin() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const tab = tabForPath(pathname)
  return (
    <div className="space-y-6">
      <PageHeader title="Admin" description="Game versions, data, syncs, the cache, community packs and accounts." />
      <Tabs
        label="Admin sections"
        value={tab}
        onChange={(id) => navigate(pathForTab(id))}
        tabs={ADMIN_TABS.map((t) => ({ id: t.id, label: t.label, content: CONTENT[t.id] }))}
      />
    </div>
  )
}
