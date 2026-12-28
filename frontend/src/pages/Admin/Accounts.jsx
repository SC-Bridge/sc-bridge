import { useState, useEffect, useCallback } from 'react'
import { authClient, useSession } from '../../lib/auth-client'
import useTimezone from '../../hooks/useTimezone'
import Section from '../Settings/Section'
import Button from '../../ui/Button'
import Select from '../../ui/Select'
import SearchField from '../../ui/SearchField'
import Tag from '../../ui/Tag'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import EmptyState from '../../ui/EmptyState'
import { Message, failed } from '../Account/accountParts'
import { authCall } from '../Account/accountApi'
import ConfirmAction from './ConfirmAction'
import { ROLES, ROLE_WORDS, adminDate, filterUsers, isDeleted, roleChangeText, userName, userStatus } from './adminFacts'

const PAGE_SIZE = 100
const ROLE_FILTER = [{ value: 'all', label: 'Every role' }, ...ROLES.map((r) => ({ value: r, label: ROLE_WORDS[r] }))]
const ROLE_OPTIONS = ROLES.map((r) => ({ value: r, label: ROLE_WORDS[r] }))

function AccountRow({ user, self, busy, timezone, onRole, onBan, onDelete, onImpersonate }) {
  const deleted = isDeleted(user)
  const locked = busy || deleted
  const name = userName(user)
  const joined = adminDate(user.createdAt, timezone)
  return (
    <li className="flex flex-col gap-4 py-4 lg:flex-row lg:items-center">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-base font-semibold text-ink">{user.name || 'No name'}</span>
          <Tag strong={userStatus(user) !== 'Active'}>{userStatus(user)}</Tag>
          {self && <Tag>You</Tag>}
        </div>
        <p className="break-all text-sm text-ink-muted">{user.email}</p>
        {joined && <p className="text-sm text-ink-muted">Joined {joined}</p>}
      </div>
      <Select
        label={`Role for ${name}`}
        hideLabel
        value={user.role || 'user'}
        onChange={(role) => { if (role !== (user.role || 'user')) onRole(user, role) }}
        options={ROLE_OPTIONS}
        disabled={locked}
        className="w-full sm:w-48"
      />
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={locked || self} onClick={() => onImpersonate(user)}>
          Sign in as<span className="sr-only"> {name}</span>
        </Button>
        <Button variant="secondary" disabled={locked || self} onClick={() => onBan(user)}>
          {user.banned ? 'Unban' : 'Ban'}<span className="sr-only"> {name}</span>
        </Button>
        <Button variant="secondary" disabled={locked || self} onClick={() => onDelete(user)}>
          Delete<span className="sr-only"> {name}</span>
        </Button>
      </div>
    </li>
  )
}

// Every account: search, role filter, role change, ban, delete and sign in as
// (impersonate). A deleted account is read-only; your own can't be banned,
// deleted or impersonated.
export default function Accounts() {
  const { timezone } = useTimezone()
  const { data: session } = useSession()
  const [users, setUsers] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [busy, setBusy] = useState(null)
  const [result, setResult] = useState(null)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [ask, setAsk] = useState(null) // { kind: 'role' | 'ban' | 'delete' | 'impersonate', user, role? }

  const fetchUsers = useCallback(async () => {
    setLoadError(false)
    try {
      const data = await authCall(authClient.admin.listUsers({ query: { limit: PAGE_SIZE } }), 'The accounts didn’t load.')
      const fetched = data?.users || []
      setUsers(fetched)
      setHasMore(fetched.length >= PAGE_SIZE)
    } catch {
      setLoadError(true)
    }
  }, [])

  useEffect(() => { fetchUsers() }, [fetchUsers])

  const loadMore = async () => {
    setLoadingMore(true)
    try {
      const data = await authCall(authClient.admin.listUsers({ query: { limit: PAGE_SIZE, offset: users.length } }), 'More accounts didn’t load.')
      const fetched = data?.users || []
      setUsers((prev) => [...prev, ...fetched])
      setHasMore(fetched.length >= PAGE_SIZE)
    } catch (err) {
      setResult(failed(err, 'More accounts didn’t load.'))
    } finally {
      setLoadingMore(false)
    }
  }

  const act = async (user, run, fallback) => {
    setBusy(user.id)
    setResult(null)
    try {
      await run()
      await fetchUsers()
    } catch (err) {
      setResult(failed(err, fallback))
    } finally {
      setBusy(null)
    }
  }

  const confirm = async () => {
    const { kind, user, role } = ask
    setAsk(null)
    const name = userName(user)
    if (kind === 'role') {
      await act(user, () => authCall(authClient.admin.setRole({ userId: user.id, role }), ''), `Unable to change ${name}’s role.`)
    } else if (kind === 'ban') {
      const ban = !user.banned
      await act(user, () => authCall(ban ? authClient.admin.banUser({ userId: user.id }) : authClient.admin.unbanUser({ userId: user.id }), ''), `Unable to ${ban ? 'ban' : 'unban'} ${name}.`)
    } else if (kind === 'delete') {
      await act(user, () => authCall(authClient.admin.removeUser({ userId: user.id }), ''), `Unable to delete ${name}.`)
    } else if (kind === 'impersonate') {
      setBusy(user.id)
      setResult(null)
      try {
        await authCall(authClient.admin.impersonateUser({ userId: user.id }), '')
        window.location.href = '/'
      } catch (err) {
        setResult(failed(err, `Unable to sign in as ${name}.`))
        setBusy(null)
      }
    }
  }

  if (loadError) return <ErrorState title="Unable to load the accounts" onRetry={fetchUsers} />
  if (!users) return <LoadingState label="Loading the accounts" />

  const shown = filterUsers(users, search, roleFilter)
  const filtered = search.trim() || roleFilter !== 'all'
  const name = ask ? userName(ask.user) : ''
  const dialog = ask && {
    role: { title: `Change ${name}’s role?`, label: ask.role === 'super_admin' ? 'Make super admin' : 'Change the role', text: roleChangeText({ name, currentRole: ask.user.role || 'user', role: ask.role }) },
    ban: ask.user.banned
      ? { title: `Unban ${name}?`, label: 'Unban', text: `${name} can sign in again.` }
      : { title: `Ban ${name}?`, label: 'Ban', text: `${name} is signed out everywhere and can’t sign in.` },
    delete: { title: `Delete ${name}?`, label: 'Delete the account', text: `${name}’s account is deleted. This can’t be undone.` },
    impersonate: { title: `Sign in as ${name}?`, label: 'Sign in as them', text: `You see the site as ${name} does until you stop. Anything you change is changed on their account.` },
  }[ask.kind]

  return (
    <Section
      id="admin-accounts"
      title="Accounts"
      description={`${shown.length.toLocaleString('en-US')} of ${users.length.toLocaleString('en-US')} account${users.length === 1 ? '' : 's'}${filtered ? ' match' : ''}.`}
    >
      <div className="flex flex-wrap items-end gap-3">
        <SearchField label="Search by name or email" value={search} onChange={setSearch} className="w-full sm:w-80" />
        <Select label="Role" value={roleFilter} onChange={setRoleFilter} options={ROLE_FILTER} />
        {filtered && <Button variant="quiet" onClick={() => { setSearch(''); setRoleFilter('all') }}>Clear</Button>}
      </div>
      <Message result={result} />
      {shown.length === 0 ? (
        <EmptyState title="No accounts match" description="Change the search or the role." />
      ) : (
        <ul aria-label="Accounts" className="divide-y divide-line">
          {shown.map((u) => (
            <AccountRow
              key={u.id}
              user={u}
              self={u.id === session?.user?.id}
              busy={busy === u.id}
              timezone={timezone}
              onRole={(user, role) => setAsk({ kind: 'role', user, role })}
              onBan={(user) => setAsk({ kind: 'ban', user })}
              onDelete={(user) => setAsk({ kind: 'delete', user })}
              onImpersonate={(user) => setAsk({ kind: 'impersonate', user })}
            />
          ))}
        </ul>
      )}
      {hasMore && (
        <Button variant="secondary" disabled={loadingMore} onClick={loadMore}>
          {loadingMore ? 'Loading…' : `Show more accounts (${users.length.toLocaleString('en-US')} shown)`}
        </Button>
      )}
      <ConfirmAction
        open={!!ask}
        onOpenChange={(open) => { if (!open) setAsk(null) }}
        title={dialog?.title || ''}
        confirmLabel={dialog?.label || ''}
        onConfirm={confirm}
      >
        {dialog && <p>{dialog.text}</p>}
      </ConfirmAction>
    </Section>
  )
}
