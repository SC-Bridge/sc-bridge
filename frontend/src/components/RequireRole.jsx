import { Navigate } from 'react-router-dom'
import { useSession } from '../lib/auth-client'

// Renders children only for a signed-in user whose role is in roles;
// everyone else goes to the dashboard.
export default function RequireRole({ roles, children }) {
  const { data: session } = useSession()
  if (!session?.user?.role || !roles.includes(session.user.role)) {
    return <Navigate to="/dashboard" replace />
  }
  return children
}
