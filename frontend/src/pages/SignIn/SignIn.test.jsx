import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

const auth = vi.hoisted(() => ({
  session: null,
  signInEmail: vi.fn(),
  signUpEmail: vi.fn(),
  social: vi.fn(),
  passkey: vi.fn(),
  magicLink: vi.fn(),
  sendVerificationEmail: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
  verifyTotp: vi.fn(),
  verifyBackupCode: vi.fn(),
  acceptInvitation: vi.fn(),
}))

vi.mock('../../lib/auth-client', () => ({
  useSession: () => ({ data: auth.session, isPending: false }),
  signIn: { email: auth.signInEmail, social: auth.social },
  signUp: { email: auth.signUpEmail },
  authClient: {
    signIn: { passkey: auth.passkey, magicLink: auth.magicLink },
    sendVerificationEmail: auth.sendVerificationEmail,
    requestPasswordReset: auth.requestPasswordReset,
    resetPassword: auth.resetPassword,
    twoFactor: { verifyTotp: auth.verifyTotp, verifyBackupCode: auth.verifyBackupCode },
    organization: { acceptInvitation: auth.acceptInvitation },
  },
}))

import Login from './Login'
import Register from './Register'
import ForgotPassword from './ForgotPassword'
import ResetPassword from './ResetPassword'
import TwoFactorVerify from './TwoFactorVerify'
import VerifyEmail from './VerifyEmail'
import AcceptInvitation from './AcceptInvitation'

function Where() {
  const loc = useLocation()
  return <p data-testid="where">{`${loc.pathname}${loc.search}${loc.hash}`}|{JSON.stringify(loc.state)}</p>
}

function renderAt(entry, element, path) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path={path} element={element} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

const fromAccount = { pathname: '/login', state: { from: { pathname: '/account', search: '?tab=password', hash: '' } } }
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

beforeEach(() => {
  Object.values(auth).forEach((v) => typeof v === 'function' && v.mockReset())
  auth.session = null
  sessionStorage.clear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('Login', () => {
  function signInWith(email = 'jean@example.test', password = 'secret123') {
    type('Email', email)
    type('Password', password)
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  }

  it('signs in and goes back to the whole address the player came from', async () => {
    auth.signInEmail.mockResolvedValue({ data: { user: {} } })
    renderAt(fromAccount, <Login />, '/login')
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
    signInWith()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toMatch(/^\/account\?tab=password\|/))
    expect(auth.signInEmail).toHaveBeenCalledWith({ email: 'jean@example.test', password: 'secret123' })
  })

  it('keeps the address for the two-factor step and stays put', async () => {
    auth.signInEmail.mockResolvedValue({ data: { twoFactorRedirect: true } })
    renderAt(fromAccount, <Login />, '/login')
    signInWith()
    await waitFor(() => expect(auth.signInEmail).toHaveBeenCalled())
    expect(sessionStorage.getItem('signInReturnTo')).toBe('/account?tab=password')
    expect(screen.queryByTestId('where')).not.toBeInTheDocument()
  })

  it('says what to do when the email and password are wrong', async () => {
    auth.signInEmail.mockResolvedValue({ error: { code: 'INVALID_EMAIL_OR_PASSWORD', status: 401, message: 'Invalid email or password' } })
    renderAt('/login', <Login />, '/login')
    signInWith()
    expect(await screen.findByRole('alert')).toHaveTextContent(/don’t match an account.*reset your password/)
  })

  it('offers to resend the confirmation link to an unconfirmed email', async () => {
    auth.signInEmail.mockResolvedValue({ error: { code: 'EMAIL_NOT_VERIFIED', status: 403 } })
    auth.sendVerificationEmail.mockResolvedValue({ data: {} })
    renderAt('/login', <Login />, '/login')
    signInWith('new@example.test')
    fireEvent.click(await screen.findByRole('button', { name: 'Send the confirmation link again' }))
    expect(await screen.findByRole('status')).toHaveTextContent('We sent a new confirmation link to new@example.test.')
    expect(auth.sendVerificationEmail).toHaveBeenCalledWith({ email: 'new@example.test' })
  })

  it('never shows a raw error when the request throws', async () => {
    auth.signInEmail.mockRejectedValue(new Error('TypeError: Failed to fetch'))
    renderAt('/login', <Login />, '/login')
    signInWith()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('SC Bridge didn’t answer. Check your connection and try again.')
    expect(alert).not.toHaveTextContent(/TypeError/)
  })

  it('sends provider sign-in back to the page the player came from', async () => {
    auth.social.mockResolvedValue({ data: { url: 'https://discord.test' } })
    renderAt(fromAccount, <Login />, '/login')
    fireEvent.click(screen.getByRole('button', { name: 'Sign in with Discord' }))
    await waitFor(() => expect(auth.social).toHaveBeenCalledWith({ provider: 'discord', callbackURL: '/account?tab=password' }))
  })

  it('shows a provider error instead of ignoring it', async () => {
    auth.social.mockResolvedValue({ error: { code: 'PROVIDER_NOT_FOUND', status: 404 } })
    renderAt('/login', <Login />, '/login')
    fireEvent.click(screen.getByRole('button', { name: 'Sign in with Twitch' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Twitch sign-in didn’t start. Try again, or use another way to sign in.')
    expect(screen.getByRole('button', { name: 'Sign in with Twitch' })).toBeEnabled()
  })

  it('signs in with a passkey and goes back', async () => {
    auth.passkey.mockResolvedValue({ data: {} })
    renderAt(fromAccount, <Login />, '/login')
    fireEvent.click(screen.getByRole('button', { name: 'Sign in with a passkey' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toMatch(/^\/account\?tab=password\|/))
  })

  it('says a cancelled passkey was cancelled', async () => {
    auth.passkey.mockResolvedValue({ error: { code: 'AUTH_CANCELLED', status: 400 } })
    renderAt('/login', <Login />, '/login')
    fireEvent.click(screen.getByRole('button', { name: 'Sign in with a passkey' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/cancelled or timed out/)
  })

  it('emails a sign-in link that comes back to the page', async () => {
    auth.magicLink.mockResolvedValue({ data: {} })
    renderAt(fromAccount, <Login />, '/login')
    const details = screen.getByText('Email me a sign-in link').closest('details')
    details.open = true
    fireEvent(details, new Event('toggle'))
    const emails = screen.getAllByLabelText('Email')
    fireEvent.change(emails[emails.length - 1], { target: { value: 'jean@example.test' } })
    fireEvent.click(screen.getByRole('button', { name: 'Email me a link' }))
    expect(await screen.findByRole('status')).toHaveTextContent('We sent a sign-in link to jean@example.test. It works for 10 minutes.')
    expect(auth.magicLink).toHaveBeenCalledWith({ email: 'jean@example.test', callbackURL: '/account?tab=password' })
  })

  it('passes where to come back to on to Create an account', () => {
    renderAt(fromAccount, <Login />, '/login')
    fireEvent.click(screen.getByRole('link', { name: 'Create an account' }))
    expect(screen.getByTestId('where').textContent).toBe('/register|{"from":{"pathname":"/account","search":"?tab=password","hash":""}}')
  })
})

describe('Register', () => {
  function fill(confirm = 'secret123') {
    type('Display name', 'Jean')
    type('Email', 'jean@example.test')
    type('Password', 'secret123')
    type('Type the password again', confirm)
  }

  it('keeps Create account off until the terms are agreed', () => {
    renderAt('/register', <Register />, '/register')
    fill()
    expect(screen.getByRole('button', { name: 'Create account' })).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled()
  })

  it('stops on passwords that differ, without asking the server', () => {
    renderAt('/register', <Register />, '/register')
    fill('secret999')
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByRole('alert')).toHaveTextContent('The two passwords don’t match.')
    expect(auth.signUpEmail).not.toHaveBeenCalled()
  })

  it('creates the account and opens Check your email', async () => {
    auth.signUpEmail.mockResolvedValue({ data: {} })
    renderAt({ pathname: '/register', state: { from: { pathname: '/join/abc' } } }, <Register />, '/register')
    fill()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/verify-email|{"email":"jean@example.test"}'))
    expect(auth.signUpEmail).toHaveBeenCalledWith({ name: 'Jean', email: 'jean@example.test', password: 'secret123', callbackURL: '/join/abc' })
  })

  it('says an email already in use should sign in instead', async () => {
    auth.signUpEmail.mockResolvedValue({ error: { code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL', status: 422 } })
    renderAt('/register', <Register />, '/register')
    fill()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('An account already uses that email. Sign in instead, or reset your password.')
  })
})

describe('ForgotPassword', () => {
  it('sends the reset link and says to check the inbox', async () => {
    auth.requestPasswordReset.mockResolvedValue({ data: {} })
    renderAt('/forgot-password', <ForgotPassword />, '/forgot-password')
    type('Email', 'jean@example.test')
    fireEvent.click(screen.getByRole('button', { name: 'Send the reset link' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Check your email' })).toBeInTheDocument()
    expect(auth.requestPasswordReset).toHaveBeenCalledWith({ email: 'jean@example.test', redirectTo: '/reset-password' })
  })
})

describe('ResetPassword', () => {
  it('asks for a new link when the page has no token', () => {
    renderAt('/reset-password', <ResetPassword />, '/reset-password')
    expect(screen.getByRole('alert')).toHaveTextContent('This page needs the link from your reset email.')
    expect(screen.getByRole('link', { name: 'Ask for a new reset link' })).toHaveAttribute('href', '/forgot-password')
  })

  it('says an expired link has run out', () => {
    renderAt('/reset-password?error=INVALID_TOKEN', <ResetPassword />, '/reset-password')
    expect(screen.getByRole('alert')).toHaveTextContent('This reset link has run out or was used already.')
  })

  it('saves the new password', async () => {
    auth.resetPassword.mockResolvedValue({ data: {} })
    renderAt('/reset-password?token=tok1', <ResetPassword />, '/reset-password')
    type('New password', 'newpass123')
    type('Type it again', 'newpass123')
    fireEvent.click(screen.getByRole('button', { name: 'Save the new password' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Your password is changed.')
    expect(auth.resetPassword).toHaveBeenCalledWith({ newPassword: 'newpass123', token: 'tok1' })
  })

  it('checks the password rules first', () => {
    renderAt('/reset-password?token=tok1', <ResetPassword />, '/reset-password')
    type('New password', 'letters')
    type('Type it again', 'letters')
    fireEvent.click(screen.getByRole('button', { name: 'Save the new password' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Use at least 8 characters.')
    expect(auth.resetPassword).not.toHaveBeenCalled()
  })
})

describe('TwoFactorVerify', () => {
  it('checks the code and goes to the address kept before the reload', async () => {
    sessionStorage.setItem('signInReturnTo', '/orgs/test?tab=members')
    auth.verifyTotp.mockResolvedValue({ data: {} })
    renderAt('/2fa', <TwoFactorVerify />, '/2fa')
    type('6-digit code', '12 34 56')
    expect(screen.getByLabelText('6-digit code')).toHaveValue('123456')
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toMatch(/^\/orgs\/test\?tab=members\|/))
    expect(auth.verifyTotp).toHaveBeenCalledWith({ code: '123456' })
  })

  it('takes a backup code', async () => {
    auth.verifyBackupCode.mockResolvedValue({ error: { code: 'INVALID_BACKUP_CODE', status: 401 } })
    renderAt('/2fa', <TwoFactorVerify />, '/2fa')
    fireEvent.click(screen.getByRole('button', { name: 'Use a backup code instead' }))
    type('Backup code', ' abcde-12345 ')
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Each code works once.')
    expect(auth.verifyBackupCode).toHaveBeenCalledWith({ code: 'abcde-12345' })
  })

  it('says a run-out step needs a fresh sign-in', async () => {
    auth.verifyTotp.mockResolvedValue({ error: { code: 'INVALID_TWO_FACTOR_COOKIE', status: 401 } })
    renderAt('/2fa', <TwoFactorVerify />, '/2fa')
    type('6-digit code', '123456')
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This sign-in step has run out. Sign in again.')
  })
})

describe('VerifyEmail', () => {
  it('names the email and resends the link', async () => {
    auth.sendVerificationEmail.mockResolvedValue({ data: {} })
    renderAt({ pathname: '/verify-email', state: { email: 'jean@example.test' } }, <VerifyEmail />, '/verify-email')
    expect(screen.getByText(/We sent a confirmation link to jean@example.test/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Send the link again' }))
    expect(await screen.findByRole('status')).toHaveTextContent('We sent a new confirmation link to jean@example.test.')
  })

  it('shows a failed resend instead of saying it was sent', async () => {
    auth.sendVerificationEmail.mockResolvedValue({ error: { status: 429 } })
    renderAt({ pathname: '/verify-email', state: { email: 'jean@example.test' } }, <VerifyEmail />, '/verify-email')
    fireEvent.click(screen.getByRole('button', { name: 'Send the link again' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many tries in a short time. Wait a minute, then try again.')
  })

  it('has no resend button without an email', () => {
    renderAt('/verify-email', <VerifyEmail />, '/verify-email')
    expect(screen.queryByRole('button', { name: 'Send the link again' })).not.toBeInTheDocument()
  })
})

describe('AcceptInvitation', () => {
  it('says a link with no invitation is broken', () => {
    renderAt('/accept-invitation', <AcceptInvitation />, '/accept-invitation')
    expect(screen.getByRole('alert')).toHaveTextContent('This link is missing its invitation.')
  })

  it('signed out, Sign in comes back to the invitation', () => {
    renderAt('/accept-invitation?id=inv1', <AcceptInvitation />, '/accept-invitation')
    fireEvent.click(screen.getByRole('link', { name: 'Sign in' }))
    expect(screen.getByTestId('where').textContent).toMatch(/^\/login\|.*"pathname":"\/accept-invitation".*"search":"\?id=inv1"/)
  })

  it('accepts and links to the org', async () => {
    auth.session = { user: { id: 'u1' } }
    auth.acceptInvitation.mockResolvedValue({ data: { organization: { slug: 'test-org' } } })
    renderAt('/accept-invitation?id=inv1', <AcceptInvitation />, '/accept-invitation')
    expect(await screen.findByRole('link', { name: 'Open the org' })).toHaveAttribute('href', '/orgs/test-org')
    expect(auth.acceptInvitation).toHaveBeenCalledWith({ invitationId: 'inv1' })
  })

  it('says why an invitation was refused', async () => {
    auth.session = { user: { id: 'u1' } }
    auth.acceptInvitation.mockResolvedValue({ error: { code: 'YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION', status: 403 } })
    renderAt('/accept-invitation?id=inv1', <AcceptInvitation />, '/accept-invitation')
    expect(await screen.findByRole('alert')).toHaveTextContent('This invitation was sent to a different email address.')
  })

  it('offers to try again when SC Bridge does not answer', async () => {
    auth.session = { user: { id: 'u1' } }
    auth.acceptInvitation.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: { organization: { slug: 'test-org' } } })
    renderAt('/accept-invitation?id=inv1', <AcceptInvitation />, '/accept-invitation')
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: 'Open the org' })).toBeInTheDocument()
  })
})
