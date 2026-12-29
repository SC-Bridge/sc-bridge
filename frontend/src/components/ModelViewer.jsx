import { useEffect, useRef, useState } from 'react'
import { createModelView } from '../lib/model/view'
import Button from '../ui/Button'

// On a phone, a model above this asks before downloading.
const PHONE_LIMIT = 50_000_000

const megabytes = (bytes) => `${(bytes / 1_000_000).toFixed(1)} MB`

function coarsePointer() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
}

/**
 * The 3D view of one item, loaded on demand by RenderViewer (React.lazy): this module
 * and three.js form their own chunk.
 */
export default function ModelViewer({ manifest, bytesStock, kind, variant = '', view = 'iso', onUnavailable }) {
  const [confirmed, setConfirmed] = useState(() => !(coarsePointer() && bytesStock > PHONE_LIMIT))
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState('loading') // loading | ready | failed
  const containerRef = useRef(null)
  const viewRef = useRef(null)
  const variantRef = useRef(variant)
  const viewRef3d = useRef(view)
  const lostRef = useRef(onUnavailable)
  variantRef.current = variant
  viewRef3d.current = view
  lostRef.current = onUnavailable

  useEffect(() => {
    if (!confirmed) return undefined
    setStatus('loading')
    setProgress(0)
    const view = createModelView(containerRef.current, {
      manifestId: manifest,
      kind,
      variant: variantRef.current,
      view: viewRef3d.current,
      onProgress: setProgress,
      onLost: () => lostRef.current?.(),
    })
    viewRef.current = view
    let live = true
    view.ready.then(
      () => live && setStatus('ready'),
      (e) => {
        console.warn('3D model failed to load', e)
        if (live) setStatus('failed')
      },
    )
    return () => {
      live = false
      viewRef.current = null
      view.dispose()
    }
  }, [confirmed, manifest, kind])

  useEffect(() => {
    viewRef.current?.setVariant(variant)
  }, [variant])

  useEffect(() => {
    viewRef.current?.setView(view)
  }, [view])

  if (!confirmed) {
    return (
      <div className="flex h-[70vh] w-full flex-col items-center justify-center gap-3 text-base text-ink-muted">
        <p>This 3D model is {megabytes(bytesStock)}.</p>
        <Button variant="secondary" onClick={() => setConfirmed(true)}>
          Load 3D
        </Button>
      </div>
    )
  }

  return (
    // The 3D studio is lit and backed dark in both themes, so its own text
    // takes the dark theme's colours (plan 58).
    <div data-theme="dark" className="relative h-[70vh] w-full overflow-hidden rounded">
      <div ref={containerRef} data-testid="model-canvas" className="h-full w-full touch-none" />
      {status === 'loading' && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-1 p-3 text-sm text-ink-muted">
          <div
            role="progressbar"
            aria-label="Loading 3D model"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
            className="h-1 w-48 overflow-hidden rounded bg-line"
          >
            <div className="h-full bg-accent" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <span>
            Loading 3D model · {Math.round(progress * 100)}% of {megabytes(bytesStock)}
          </span>
        </div>
      )}
      {status === 'failed' && (
        <p className="absolute inset-0 flex items-center justify-center text-sm text-ink-muted">
          The 3D model couldn't be loaded
        </p>
      )}
    </div>
  )
}
