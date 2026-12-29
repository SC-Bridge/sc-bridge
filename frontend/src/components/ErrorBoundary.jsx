import React from 'react'
import Button from '../ui/Button'

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info?.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children

    const isChunkError =
      this.state.error?.name === 'ChunkLoadError' ||
      this.state.error?.message?.includes('Failed to fetch dynamically imported module') ||
      this.state.error?.message?.includes('Loading chunk')

    return (
      <div role="alert" className="flex min-h-screen items-center justify-center bg-surface-page text-ink-muted">
        <div className="max-w-sm space-y-4 p-8 text-center">
          {isChunkError ? (
            <>
              <p className="font-display text-lg font-semibold text-ink">App Updated</p>
              <p className="text-base">A new version is available. Reload to continue.</p>
            </>
          ) : (
            <>
              <p className="font-display text-lg font-semibold text-ink">Something went wrong</p>
              <p className="text-base">An unexpected error occurred. Please refresh the page.</p>
            </>
          )}
          <Button onClick={() => window.location.reload()} className="mt-2">
            Reload
          </Button>
        </div>
      </div>
    )
  }
}
