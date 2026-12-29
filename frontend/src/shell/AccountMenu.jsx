import { useNavigate } from 'react-router-dom'
import { LogIn, LogOut, Moon, Settings, Shield, Sun, User, UserPlus, Users } from 'lucide-react'
import Menu from '../ui/Menu'
import Button from '../ui/Button'
import IconButton from '../ui/IconButton'
import { useSession, signOut } from '../lib/auth-client'
import { useThemeChoice } from '../hooks/useTheme'

const ADMIN_ROLES = ['admin', 'super_admin']

// The account entries (navigation.md): Account, Settings, Admin for admins,
// Users for super admins (as in the old sidebar), Sign out. Signed out: Sign
// in and Register. Shared by the desktop account menu and the phone menu sheet.
// Returns { user, items }; items fit the kit Menu.
export function useAccountItems() {
  const navigate = useNavigate()
  const { data: session } = useSession()
  const user = session?.user ?? null
  const { theme, setTheme } = useThemeChoice()
  // One entry that says what it does: the theme you would switch to.
  const themeItem = theme === 'light'
    ? { id: 'theme', label: 'Dark theme', icon: Moon, onSelect: () => setTheme('dark') }
    : { id: 'theme', label: 'Light theme', icon: Sun, onSelect: () => setTheme('light') }

  if (!user) {
    return {
      user,
      items: [
        { id: 'sign-in', label: 'Sign in', icon: LogIn, onSelect: () => navigate('/login') },
        { id: 'register', label: 'Register', icon: UserPlus, onSelect: () => navigate('/register') },
        themeItem,
      ],
    }
  }

  const role = user.role || 'user'
  const items = [
    { id: 'account', label: 'Account', icon: User, onSelect: () => navigate('/account') },
    { id: 'settings', label: 'Settings', icon: Settings, onSelect: () => navigate('/settings') },
    ADMIN_ROLES.includes(role) && { id: 'admin', label: 'Admin', icon: Shield, onSelect: () => navigate('/admin') },
    role === 'super_admin' && { id: 'users', label: 'Users', icon: Users, onSelect: () => navigate('/users') },
    themeItem,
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
  return { user, items }
}

// The account menu in the desktop top bar.
export default function AccountMenu() {
  const { user, items } = useAccountItems()

  if (!user) {
    return <Menu trigger={<IconButton label="Account menu" icon={User} />} items={items} />
  }

  const name = user.name || user.email
  return (
    <Menu
      trigger={
        <Button variant="quiet" aria-label={`Account menu, ${name}`} className="px-2">
          {user.image ? (
            <img src={user.image} alt="" className="h-7 w-7 rounded-full border border-line object-cover" />
          ) : (
            <User aria-hidden="true" className="h-5 w-5" />
          )}
          <span className="hidden max-w-40 truncate lg:inline">{name}</span>
        </Button>
      }
      items={items}
    />
  )
}
