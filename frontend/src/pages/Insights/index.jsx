import { useLocation, useNavigate } from 'react-router-dom'
import PageHeader from '../../ui/PageHeader'
import Tabs from '../../ui/Tabs'
import Analysis from '../Analysis'
import AnalysisHistory from '../AnalysisHistory'
import FleetInsights from './FleetInsights'
import { tabForPath, PATH_FOR_TAB } from './insightsFacts'

// Insights (UX overhaul plan 45): one page with three tabs, each keeping its
// old address. /insights is the Fleet tab, /analysis the AI analysis and
// /analysis/history the saved analyses. Switching tab goes to that address
// and keeps the account filter (?accts); only the open tab is rendered, so
// only its requests run.

export default function Insights() {
  const location = useLocation()
  const navigate = useNavigate()
  const tab = tabForPath(location.pathname)

  const onChange = (id) => {
    const accts = new URLSearchParams(location.search).get('accts')
    navigate({ pathname: PATH_FOR_TAB[id], search: accts ? `?accts=${encodeURIComponent(accts)}` : '' })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Insights"
        description="What your fleet covers, what it lacks and how it is insured, with AI analysis if you add your own key."
      />
      <Tabs
        label="Insights"
        value={tab}
        onChange={onChange}
        tabs={[
          { id: 'fleet', label: 'Fleet', content: <FleetInsights /> },
          { id: 'ai', label: 'AI analysis', content: <Analysis /> },
          { id: 'history', label: 'History', content: <AnalysisHistory /> },
        ]}
      />
    </div>
  )
}
