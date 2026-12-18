import { useNavigate } from 'react-router-dom'
import PageHeader from '../../ui/PageHeader'
import Tabs from '../../ui/Tabs'

// Crafting's three pages as one tab row (UX overhaul plan 24). Each tab keeps
// its own address, so a tab is a page change and the selected one shows the
// page's content.
const TABS = [
  { id: 'blueprints', label: 'Blueprints', to: '/crafting' },
  { id: 'sim', label: 'Quality sim', to: '/crafting/sim' },
  { id: 'saved', label: 'My blueprints', to: '/crafting/saved' },
]

export default function CraftingTabs({ current, children }) {
  const navigate = useNavigate()
  const tabs = TABS.map((t) => ({ id: t.id, label: t.label, content: t.id === current ? children : null }))
  return (
    <div className="space-y-8">
      <PageHeader
        title="Crafting"
        description="Every blueprint with what it makes and what it needs, the quality you can reach, and the blueprints you have."
      />
      <Tabs label="Crafting" tabs={tabs} value={current} onChange={(id) => navigate(TABS.find((t) => t.id === id).to)} />
    </div>
  )
}
