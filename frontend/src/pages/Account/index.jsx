import { useState, useEffect, useCallback } from 'react'
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import { useSession, authClient, signOut } from '../../lib/auth-client'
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
import PasswordSection from './PasswordSection'
import TwoFactorSection from './TwoFactorSection'
import PasskeySection from './PasskeySection'
import SessionsSection from './SessionsSection'
import { getProviders } from './accountApi'
import { accountTabs, tabFromAddress, roleLabel } from './accountFacts'

// /account. Profile, RSI profile, RSI accounts, Linked accounts and Data and
// privacy are on the Showroom kit (UX plan 53); Password, Two-factor, Passkeys
// and Sessions keep their old sections until plan 54. Each tab has its own
// address (?tab=); old /account#section-… links open the matching tab.
export default function Account() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: session, isPending } = useSession()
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

  // ── Security tabs (old sections until plan 54) ───────────────────────────
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordSaving, setPasswordSaving] = useState(false)
  const [passwordMsg, setPasswordMsg] = useState(null)
  const [passwordError, setPasswordError] = useState(null)
  const [initPw, setInitPw] = useState('')
  const [initPwConfirm, setInitPwConfirm] = useState('')
  const [initPwSaving, setInitPwSaving] = useState(false)
  const [initPwMsg, setInitPwMsg] = useState(null)
  const [initPwError, setInitPwError] = useState(null)

  const [sessions, setSessions] = useState([])
  const [sessionsLoading, setSessionsLoading] = useState(true)

  const [totpUri, setTotpUri] = useState(null)
  const [backupCodes, setBackupCodes] = useState(null)
  const [totpCode, setTotpCode] = useState('')
  const [twoFALoading, setTwoFALoading] = useState(false)
  const [twoFAError, setTwoFAError] = useState(null)
  const [twoFAMsg, setTwoFAMsg] = useState(null)
  const [twoFAPassword, setTwoFAPassword] = useState('')
  const [showEnablePrompt, setShowEnablePrompt] = useState(false)
  const [showDisablePrompt, setShowDisablePrompt] = useState(false)

  const [passkeys, setPasskeys] = useState([])
  const [passkeysLoading, setPasskeysLoading] = useState(true)
  const [passkeyError, setPasskeyError] = useState(null)
  const [passkeyMsg, setPasskeyMsg] = useState(null)
  const [showPasskeyNamePrompt, setShowPasskeyNamePrompt] = useState(false)
  const [passkeyNameInput, setPasskeyNameInput] = useState('')
  const [editingPasskeyId, setEditingPasskeyId] = useState(null)
  const [editingPasskeyName, setEditingPasskeyName] = useState('')

  const fetchSessions = useCallback(async () => {
    setSessionsLoading(true)
    try {
      const result = await authClient.listSessions()
      setSessions(result.data || [])
    } catch {
      // Sessions listing may not be available
    } finally {
      setSessionsLoading(false)
    }
  }, [])

  const fetchPasskeys = useCallback(async () => {
    setPasskeysLoading(true)
    try {
      const result = await authClient.passkey.listUserPasskeys()
      setPasskeys(result.data || [])
    } catch {
      // Passkey listing may not be available
    } finally {
      setPasskeysLoading(false)
    }
  }, [])

  useEffect(() => { fetchSessions() }, [fetchSessions])
  useEffect(() => { fetchPasskeys() }, [fetchPasskeys])

  const checkNewPassword = (pw, confirm) => {
    if (pw !== confirm) return 'Passwords do not match'
    if (pw.length < 8) return 'Password must be at least 8 characters'
    if (!/[a-zA-Z]/.test(pw)) return 'Password must contain at least one letter'
    if (!/[0-9]/.test(pw)) return 'Password must contain at least one number'
    return null
  }

  const handleChangePassword = async (e) => {
    e.preventDefault()
    setPasswordError(null)
    setPasswordMsg(null)
    const problem = checkNewPassword(newPassword, confirmPassword)
    if (problem) { setPasswordError(problem); return }
    setPasswordSaving(true)
    try {
      await authClient.changePassword({ currentPassword, newPassword })
      setPasswordMsg('Password changed')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setTimeout(() => setPasswordMsg(null), 3000)
    } catch (err) {
      setPasswordError(err.message || 'Failed to change password')
    } finally {
      setPasswordSaving(false)
    }
  }

  const handleSetPassword = async (e) => {
    e.preventDefault()
    setInitPwError(null)
    setInitPwMsg(null)
    const problem = checkNewPassword(initPw, initPwConfirm)
    if (problem) { setInitPwError(problem); return }
    setInitPwSaving(true)
    try {
      const resp = await fetch('/api/account/set-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ newPassword: initPw }),
      })
      const data = await resp.json().catch(() => ({}))
      if (!resp.ok) {
        setInitPwError(data.message || data.error || 'Failed to set password')
      } else {
        setInitPwMsg('Password set successfully')
        setInitPw('')
        setInitPwConfirm('')
        await loadProviders()
        setTimeout(() => setInitPwMsg(null), 3000)
      }
    } catch (err) {
      setInitPwError(err.message || 'Failed to set password')
    } finally {
      setInitPwSaving(false)
    }
  }

  const handleEnable2FA = async () => {
    setTwoFALoading(true)
    setTwoFAError(null)
    try {
      const result = await authClient.twoFactor.enable({ password: twoFAPassword })
      if (result.data?.totpURI) {
        setTotpUri(result.data.totpURI)
        setBackupCodes(result.data.backupCodes || null)
        setShowEnablePrompt(false)
        setTwoFAPassword('')
      } else if (result.error) {
        setTwoFAError(result.error.message || 'Failed to enable 2FA')
      }
    } catch (err) {
      setTwoFAError(err.message || 'Failed to enable 2FA')
    } finally {
      setTwoFALoading(false)
    }
  }

  const handleVerify2FA = async () => {
    setTwoFALoading(true)
    setTwoFAError(null)
    try {
      const result = await authClient.twoFactor.verifyTotp({ code: totpCode })
      if (result.error) {
        setTwoFAError(result.error.message || 'Invalid code')
      } else {
        setTwoFAMsg('Two-factor authentication enabled')
        setTotpUri(null)
        setTotpCode('')
        setTimeout(() => setTwoFAMsg(null), 3000)
      }
    } catch (err) {
      setTwoFAError(err.message || 'Verification failed')
    } finally {
      setTwoFALoading(false)
    }
  }

  const handleDisable2FA = async () => {
    setTwoFALoading(true)
    setTwoFAError(null)
    try {
      await authClient.twoFactor.disable({ password: twoFAPassword })
      setTwoFAMsg('Two-factor authentication disabled')
      setShowDisablePrompt(false)
      setTwoFAPassword('')
      setTimeout(() => setTwoFAMsg(null), 3000)
    } catch (err) {
      setTwoFAError(err.message || 'Failed to disable 2FA')
    } finally {
      setTwoFALoading(false)
    }
  }

  const handleAddPasskey = async () => {
    setPasskeyError(null)
    try {
      const opts = passkeyNameInput.trim() ? { name: passkeyNameInput.trim() } : {}
      await authClient.passkey.addPasskey(opts)
      await fetchPasskeys()
      setShowPasskeyNamePrompt(false)
      setPasskeyNameInput('')
      setPasskeyMsg('Passkey added successfully')
      setTimeout(() => setPasskeyMsg(null), 5000)
    } catch (err) {
      setPasskeyError(err.message || 'Failed to add passkey')
    }
  }

  const handleUpdatePasskey = async (id) => {
    setPasskeyError(null)
    try {
      await authClient.passkey.updatePasskey({ id, name: editingPasskeyName.trim() })
      await fetchPasskeys()
      setEditingPasskeyId(null)
      setEditingPasskeyName('')
    } catch (err) {
      setPasskeyError(err.message || 'Failed to rename passkey')
    }
  }

  const handleDeletePasskey = async (passkeyId) => {
    if (!window.confirm('Remove this passkey?')) return
    setPasskeyError(null)
    try {
      await authClient.passkey.deletePasskey({ id: passkeyId })
      await fetchPasskeys()
    } catch (err) {
      setPasskeyError(err.message || 'Failed to remove passkey')
    }
  }

  const handleRevokeSession = async (sessionToken) => {
    const isCurrent = sessionToken === session?.session?.token
    if (isCurrent && !window.confirm('This will sign you out. Continue?')) return
    try {
      await authClient.revokeSession({ token: sessionToken })
      if (isCurrent) {
        await signOut()
        navigate('/login', { replace: true })
        return
      }
      await fetchSessions()
    } catch {
      // Silently fail
    }
  }

  const handleRevokeAllSessions = async () => {
    if (!window.confirm('This will sign you out of all devices, including this one. Continue?')) return
    try {
      await authClient.revokeSessions()
      await signOut()
      navigate('/login', { replace: true })
    } catch {
      // Silently fail
    }
  }

  if (isPending) return <LoadingState label="Loading your account" />
  if (!user) return null

  const role = roleLabel(user.role)
  const contentFor = {
    profile: <ProfileTab user={user} emailChanged={emailChanged} />,
    rsi: <RsiProfileTab zone={timezone} />,
    'rsi-accounts': <RsiAccountsSection />,
    linked: <LinkedAccountsTab providers={{ ...providers, reload: loadProviders }} onOpenTab={openTab} />,
    password: (
      <PasswordSection
        hasPassword={hasPassword}
        providers={providers.data?.providers || []}
        currentPassword={currentPassword} setCurrentPassword={setCurrentPassword}
        newPassword={newPassword} setNewPassword={setNewPassword}
        confirmPassword={confirmPassword} setConfirmPassword={setConfirmPassword}
        passwordSaving={passwordSaving} passwordMsg={passwordMsg} passwordError={passwordError}
        onChangePassword={handleChangePassword}
        initPw={initPw} setInitPw={setInitPw}
        initPwConfirm={initPwConfirm} setInitPwConfirm={setInitPwConfirm}
        initPwSaving={initPwSaving} initPwMsg={initPwMsg} initPwError={initPwError}
        onSetPassword={handleSetPassword}
      />
    ),
    'two-factor': (
      <TwoFactorSection
        user={user}
        hasPassword={hasPassword}
        totpUri={totpUri} setTotpUri={setTotpUri}
        backupCodes={backupCodes} setBackupCodes={setBackupCodes}
        totpCode={totpCode} setTotpCode={setTotpCode}
        twoFALoading={twoFALoading} twoFAError={twoFAError} twoFAMsg={twoFAMsg} setTwoFAMsg={setTwoFAMsg}
        twoFAPassword={twoFAPassword} setTwoFAPassword={setTwoFAPassword}
        showEnablePrompt={showEnablePrompt} setShowEnablePrompt={setShowEnablePrompt}
        showDisablePrompt={showDisablePrompt} setShowDisablePrompt={setShowDisablePrompt}
        setTwoFAError={setTwoFAError}
        onEnable2FA={handleEnable2FA}
        onVerify2FA={handleVerify2FA}
        onDisable2FA={handleDisable2FA}
      />
    ),
    passkeys: (
      <PasskeySection
        timezone={timezone}
        passkeys={passkeys} passkeysLoading={passkeysLoading}
        passkeyError={passkeyError} passkeyMsg={passkeyMsg}
        showPasskeyNamePrompt={showPasskeyNamePrompt} setShowPasskeyNamePrompt={setShowPasskeyNamePrompt}
        passkeyNameInput={passkeyNameInput} setPasskeyNameInput={setPasskeyNameInput}
        editingPasskeyId={editingPasskeyId} setEditingPasskeyId={setEditingPasskeyId}
        editingPasskeyName={editingPasskeyName} setEditingPasskeyName={setEditingPasskeyName}
        onAddPasskey={handleAddPasskey}
        onUpdatePasskey={handleUpdatePasskey}
        onDeletePasskey={handleDeletePasskey}
      />
    ),
    sessions: (
      <SessionsSection
        timezone={timezone}
        session={session}
        sessions={sessions} sessionsLoading={sessionsLoading}
        onRevokeSession={handleRevokeSession}
        onRevokeAllSessions={handleRevokeAllSessions}
      />
    ),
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
