import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useSession } from '../lib/auth-client'
import LoadingState from './LoadingState'

// Renders children for a signed-in player. Signed out, it shows signedOut
// when given (a page that explains itself and offers sign in), otherwise it
// sends the player to the sign-in page and back here after.
export default function RequireAuth({ children, signedOut }) {
  const { data: session, isPending } = useSession()
  const location = useLocation()

  if (isPending) {
    return <LoadingState fullScreen />
  }

  if (!session?.user) {
    if (signedOut) return signedOut
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return children
}
