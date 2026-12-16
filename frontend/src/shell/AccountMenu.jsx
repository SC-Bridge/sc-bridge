import { useNavigate } from 'react-router-dom'
import { LogIn, LogOut, Settings, Shield, User, UserPlus, Users } from 'lucide-react'
import Menu from '../ui/Menu'
import Button from '../ui/Button'
import IconButton from '../ui/IconButton'
import { useSession, signOut } from '../lib/auth-client'

const ADMIN_ROLES = ['admin', 'super_admin']

// The account menu (navigation.md): Account, Settings, Admin and Users for
// admins, sign out. Signed out, it offers sign in and register. Users stays
// super-admin only, as in the old sidebar.
export default function AccountMenu() {
  const navigate = useNavigate()
  const { data: session } = useSession()
  const user = session?.user

  if (!user) {
    return (
      <Menu
        trigger={<IconButton label="Account menu" icon={User} />}
        items={[
          { id: 'sign-in', label: 'Sign in', icon: LogIn, onSelect: () => navigate('/login') },
          { id: 'register', label: 'Register', icon: UserPlus, onSelect: () => navigate('/register') },
        ]}
      />
    )
  }

  const role = user.role || 'user'
  const name = user.name || user.email
  const items = [
    { id: 'account', label: 'Account', icon: User, onSelect: () => navigate('/account') },
    { id: 'settings', label: 'Settings', icon: Settings, onSelect: () => navigate('/settings') },
    ADMIN_ROLES.includes(role) && { id: 'admin', label: 'Admin', icon: Shield, onSelect: () => navigate('/admin') },
    role === 'super_admin' && { id: 'users', label: 'Users', icon: Users, onSelect: () => navigate('/users') },
    {
      id: 'sign-out',
      label: 'Sign out',
      icon: LogOut,
      onSelect: async () => {
        await signOut()
        navigate('/')
      },
    },
  ].filter(Boolean)

  return (
    <Menu
      trigger={
        <Button variant="quiet" aria-label={`Account menu, ${name}`} className="px-2">
          {user.image ? (
            <img src={user.image} alt="" className="h-7 w-7 rounded-full border border-line object-cover" />
          ) : (
            <User aria-hidden="true" className="h-5 w-5" />
          )}
          <span className="hidden max-w-40 truncate md:inline">{name}</span>
        </Button>
      }
      items={items}
    />
  )
}
