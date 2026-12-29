import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import LoadingState from './LoadingState'
import ErrorBoundary from './ErrorBoundary'
import AvatarCropDialog from './AvatarCropDialog'

// UX overhaul plan 58: shared pieces outside the pages moved onto the theme
// colours, so they read in dark and light. The style guard (ui/rebuilt-files.json)
// keeps the old greys out; these check what the player meets.

vi.mock('react-easy-crop', () => ({ default: () => <div data-testid="cropper" /> }))

describe('LoadingState', () => {
  it('says what is loading, on the theme colours', () => {
    render(<LoadingState message="Loading ships" fullScreen />)
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading ships')
    expect(status.className).toMatch(/\bbg-surface-page\b/)
    expect(screen.getByText('Loading ships').className).toMatch(/\btext-ink-muted\b/)
  })
})

describe('ErrorBoundary', () => {
  function Boom() {
    throw new Error('boom')
  }

  it('shows what went wrong and a Reload button instead of a blank page', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<ErrorBoundary><Boom /></ErrorBoundary>)
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong')
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    errors.mockRestore()
  })
})

describe('AvatarCropDialog', () => {
  const file = new File(['x'], 'me.png', { type: 'image/png' })

  it('is a titled dialog with zoom, rotate, Cancel and Save', async () => {
    const onCancel = vi.fn()
    render(<AvatarCropDialog open file={file} onCancel={onCancel} onSave={() => {}} />)
    const dialog = screen.getByRole('dialog', { name: 'Crop headshot' })
    expect(screen.getByRole('slider', { name: /zoom/i })).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: /rotate/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /save headshot/i })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalled()
    expect(dialog).toBeInTheDocument()
  })

  it('renders nothing while closed', () => {
    render(<AvatarCropDialog open={false} file={null} onCancel={() => {}} onSave={() => {}} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
