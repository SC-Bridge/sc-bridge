import { useState, useEffect, useCallback } from 'react'
import { useSearchParams, useLocation } from 'react-router-dom'
import { useSession } from '../../lib/auth-client'
import useTimezone from '../../hooks/useTimezone'
import { useStatus } from '../../hooks/useAPI'
import PageHeader from '../../ui/PageHeader'
import Tabs from '../../ui/Tabs'
import Tag from '../../ui/Tag'
import LoadingState from '../../ui/LoadingState'

import ProfileTab from './ProfileTab'
import RsiProfileTab from './RsiProfileTab'
import RsiAccountsSection from './RsiAccountsSection'
import LinkedAccountsTab from './LinkedAccountsTab'
import DataPrivacyTab from './DataPrivacyTab'
import PasswordTab from './PasswordTab'
import TwoFactorTab from './TwoFactorTab'
import PasskeysTab from './PasskeysTab'
import SessionsTab from './SessionsTab'
import { getProviders } from './accountApi'
import { accountTabs, tabFromAddress, roleLabel } from './accountFacts'

// /account on the Showroom kit: Profile, RSI profile, RSI accounts, Linked
// accounts and Data and privacy (UX plan 53); Password, Two-factor, Passkeys
// and Sessions (plan 54). Each tab has its own address (?tab=); old
// /account#section-… links open the matching tab.
export default function Account() {
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: session, isPending, refetch } = useSession()
  const { timezone } = useTimezone()
  const { data: appStatus } = useStatus()
  const user = session?.user

  const tabs = accountTabs({ multiAccount: !!appStatus?.features?.multiAccount })
  const tab = tabFromAddress(searchParams.get('tab'), location.hash, tabs)
  const [emailChanged] = useState(searchParams.get('emailChanged') === 'true')
  useEffect(() => {
    if (!searchParams.has('emailChanged')) return
    const next = new URLSearchParams(searchParams)
    next.delete('emailChanged')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  const openTab = (id) => setSearchParams(id === 'profile' ? {} : { tab: id })

  // Sign-in methods: Linked accounts lists them, Password and Two-factor need
  // to know whether a password is set.
  const [providers, setProviders] = useState({ data: null, error: null })
  const loadProviders = useCallback(async () => {
    setProviders((p) => ({ ...p, error: null }))
    try {
      setProviders({ data: await getProviders(), error: null })
    } catch (err) {
      setProviders({ data: null, error: err })
    }
  }, [])
  useEffect(() => { loadProviders() }, [loadProviders])
  const hasPassword = providers.data ? !!providers.data.hasPassword : (providers.error ? true : null)

  if (isPending) return <LoadingState label="Loading your account" />
  if (!user) return null

  const role = roleLabel(user.role)
  const contentFor = {
    profile: <ProfileTab user={user} emailChanged={emailChanged} />,
    rsi: <RsiProfileTab zone={timezone} />,
    'rsi-accounts': <RsiAccountsSection />,
    linked: <LinkedAccountsTab providers={{ ...providers, reload: loadProviders }} onOpenTab={openTab} />,
    password: (
      <PasswordTab
        hasPassword={hasPassword}
        providers={providers.data?.providers || []}
        onPasswordSet={loadProviders}
      />
    ),
    'two-factor': <TwoFactorTab user={user} hasPassword={hasPassword} onChanged={refetch} onOpenTab={openTab} />,
    passkeys: <PasskeysTab zone={timezone} />,
    sessions: <SessionsTab zone={timezone} currentToken={session?.session?.token} />,
    data: <DataPrivacyTab />,
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Account"
        description={user.email}
        actions={role ? <Tag strong>{role}</Tag> : null}
      />
      <Tabs
        label="Account"
        value={tab}
        onChange={openTab}
        tabs={tabs.map((t) => ({ ...t, content: contentFor[t.id] }))}
      />
    </div>
  )
}
