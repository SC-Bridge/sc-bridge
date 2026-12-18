import { Navigate, useLocation, useParams } from 'react-router-dom'

// /loot/:uuid opened the old slide-over. Every item now has one detail page,
// so the older address goes there, keeping its query (UX overhaul plan 22).
export default function LootItemRedirect() {
  const { uuid } = useParams()
  const { search } = useLocation()
  return <Navigate to={`/loot/${encodeURIComponent(uuid)}/detail${search}`} replace />
}
