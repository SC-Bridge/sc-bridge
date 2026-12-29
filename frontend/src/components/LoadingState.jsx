// The loading spinner for a route or a lazy page (fullScreen fills the window).
// Theme colours, so it reads in dark and light (plan 58).
export default function LoadingState({ message = 'Loading...', fullScreen = false }) {
  return (
    <div className={`flex items-center justify-center ${fullScreen ? 'min-h-screen bg-surface-page' : 'h-64'}`} role="status" aria-live="polite">
      <div className="text-center">
        <div className="mb-4 inline-block h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" aria-hidden="true"></div>
        <p className="text-sm text-ink-muted">{message}</p>
      </div>
    </div>
  )
}
