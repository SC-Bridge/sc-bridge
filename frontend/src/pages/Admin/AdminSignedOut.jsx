import { useLocation } from 'react-router-dom'
import PageHeader from '../../ui/PageHeader'
import LinkButton from '../../ui/LinkButton'

// /admin and /users while signed out: what the pages are and a way in. Only
// admin accounts can open them once signed in.
export default function AdminSignedOut() {
  const location = useLocation()
  return (
    <PageHeader
      title="Admin"
      description="SC Bridge’s admin pages: game versions, data, syncs, the cache, community packs and accounts. Sign in with an admin account to open them."
      actions={<LinkButton to="/login" state={{ from: location }} variant="primary">Sign in</LinkButton>}
    />
  )
}
