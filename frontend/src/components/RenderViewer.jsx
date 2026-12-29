import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { X } from 'lucide-react'
import { useRenderVariants } from '../hooks/useRenderVariants'
import { renderUrl } from '../lib/renders'
import { hasWebGL2 } from '../lib/webgl'
import ItemImage from './ItemImage'
import { focusRing } from '../ui/focusRing'

// three.js and the 3D view: their own chunk, fetched only when 3D is opened.
const ModelViewer = lazy(() => import('./ModelViewer'))
const NO_WEBGL = "3D isn't available in this browser"

// Keep the first entry for each hash; variants that share an image appear once.
function dedupeByHash(variants) {
  const seen = new Set()
  return variants.filter((v) => {
    if (seen.has(v.hash)) return false
    seen.add(v.hash)
    return true
  })
}

/**
 * Large render view: the 2048 image of the selected variant with a strip of 512 thumbnails.
 * The selected variant is mirrored to `?render=<variant>` (history replaced), plus `?render_view=<view>` when the
 * variant has pictures from several views and another one is shown; the close handler removes both.
 * Not `view`: pages already use that for their own layout.
 * Where the item has a model (useRenderVariants gives none while `model3d` is off), a 3D toggle swaps the picture for
 * ModelViewer; `?render3d=1` beside `?render=` marks it open, so a link opens straight into 3D.
 */
export default function RenderViewer({ kind, itemKey, initialVariant = '', title, onClose }) {
  const { variants, model, loading } = useRenderVariants(kind, itemKey)
  const [searchParams, setSearchParams] = useSearchParams()
  const items = useMemo(() => dedupeByHash(variants), [variants])
  // A paint can have pictures from more than one view (a ship's iso and side), so a picture is
  // named by variant and view; `?render_view=` is only in the link when the variant alone would
  // open a different picture.
  const [selected, setSelected] = useState(() => ({
    variant: searchParams.get('render') ?? initialVariant,
    view: searchParams.get('render_view'),
  }))
  const dialogRef = useRef(null)

  // Resolve against every variant first: the requested one may share a hash with an earlier entry.
  const requested =
    (selected.view && variants.find((v) => v.variant === selected.variant && v.view === selected.view)) ||
    variants.find((v) => v.variant === selected.variant)
  const index = requested ? Math.max(0, items.findIndex((v) => v.hash === requested.hash)) : 0
  const current = items[index] ?? null
  const [failure, setFailure] = useState({ hash: null, stage: 0 })
  // 0 = 2048 render, 1 = 512 render, 2 = placeholder; resets when the shown hash changes
  const stage = current && failure.hash === current.hash ? failure.stage : 0

  const can3d = Boolean(model)
  const wants3d = can3d && searchParams.get('render3d') === '1'
  // Checked before the 3D chunk is requested; a browser without WebGL2 never downloads three.js.
  const webgl = useMemo(() => (wants3d ? hasWebGL2() : null), [wants3d])
  const [unavailable, setUnavailable] = useState(false)
  const show3d = wants3d && webgl === true
  // The paint asked for (possibly deduped into an earlier entry's picture), for setPaint.
  const variant = requested ? requested.variant : (current?.variant ?? '')

  const set3d = useCallback(
    (on) => {
      setSearchParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          if (on) p.set('render3d', '1')
          else p.delete('render3d')
          return p
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const leave3dUnavailable = useCallback(() => {
    setUnavailable(true)
    set3d(false)
  }, [set3d])

  // A render3d link opened in a browser without WebGL2: show the picture and say why.
  useEffect(() => {
    if (wants3d && webgl === false) leave3dUnavailable()
  }, [wants3d, webgl, leave3dUnavailable])

  const toggle3d = () => {
    if (show3d) return set3d(false)
    if (!hasWebGL2()) return setUnavailable(true)
    setUnavailable(false)
    set3d(true)
  }

  const select = useCallback(
    (i) => {
      const next = items[i]
      if (!next) return
      setSelected({ variant: next.variant, view: next.view })
      const byVariant = variants.find((v) => v.variant === next.variant)
      setSearchParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          p.set('render', next.variant)
          if (byVariant && byVariant.hash !== next.hash) p.set('render_view', next.view)
          else p.delete('render_view')
          return p
        },
        { replace: true },
      )
    },
    [items, variants, setSearchParams],
  )

  // Every way of closing (Esc, backdrop, close button) removes ?render= first.
  const close = useCallback(() => {
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.delete('render')
        p.delete('render_view')
        p.delete('render3d')
        return p
      },
      { replace: true },
    )
    onClose?.()
  }, [setSearchParams, onClose])

  // Captured on window so the viewer sees keys first; Escape stops there, so a
  // panel or modal underneath that also closes on Escape stays open.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close()
      }
      else if (e.key === 'ArrowRight') select(Math.min(index + 1, items.length - 1))
      else if (e.key === 'ArrowLeft') select(Math.max(index - 1, 0))
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [index, items.length, select, close])

  useEffect(() => {
    const previous = document.activeElement
    dialogRef.current?.focus()
    return () => {
      if (previous instanceof HTMLElement) previous.focus()
    }
  }, [])

  const caption = current ? current.name || (current.variant === '' ? title : current.variant) : title

  // Portal to <body>: an ancestor with backdrop-filter or transform (e.g. a .panel card)
  // becomes the containing block for position:fixed and would clip the overlay to itself.
  // React events still bubble through the component tree, so callers' handlers keep working.
  return createPortal(
    <div
      data-testid="render-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-md"
      onClick={close}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title ? `${title} renders` : 'Renders'}
        tabIndex={-1}
        className="relative flex max-h-full w-full max-w-5xl flex-col gap-3 rounded-xl border border-line bg-surface-card p-4 text-ink shadow-lg outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Close"
          onClick={close}
          className={`absolute right-2 top-2 inline-flex h-11 w-11 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-raised hover:text-ink ${focusRing}`}
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </button>

        {can3d && (
          <div className="flex items-center gap-3 pr-12">
            <button
              type="button"
              aria-pressed={show3d}
              onClick={toggle3d}
              className={`min-h-11 rounded-lg border px-4 text-sm font-medium transition-colors ${show3d ? 'border-ink bg-ink text-surface-page' : 'border-line bg-surface-card text-ink hover:bg-surface-raised'} ${focusRing}`}
            >
              3D
            </button>
            {unavailable && (
              <p role="status" className="text-sm text-ink-muted">
                {NO_WEBGL}
              </p>
            )}
          </div>
        )}

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto">
          {show3d ? (
            <Suspense fallback={<p className="py-16 text-sm text-ink-muted">Loading 3D viewer…</p>}>
              <ModelViewer
                manifest={model.manifest}
                bytesStock={model.bytesStock}
                kind={kind}
                variant={variant}
                view={current?.view}
                onUnavailable={leave3dUnavailable}
              />
            </Suspense>
          ) : current && stage < 2 ? (
            <img
              src={renderUrl(current, stage === 0 ? 2048 : 512)}
              onError={() => setFailure({ hash: current.hash, stage: stage + 1 })}
              alt={caption || ''}
              width={current.width}
              height={current.height}
              style={{ maxWidth: current.width }}
              className="h-auto max-h-[70vh] w-full object-contain"
            />
          ) : current ? (
            <p className="py-16 text-sm text-ink-muted">Image unavailable</p>
          ) : (
            <p className="py-16 text-sm text-ink-muted">{loading ? 'Loading renders…' : 'No renders available'}</p>
          )}
        </div>

        <p data-testid="caption" className="text-center text-base text-ink">
          {caption}
        </p>

        {items.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {items.map((v, i) => {
              const label = v.name || (v.variant === '' ? title : v.variant)
              return (
                <button
                  key={v.hash}
                  type="button"
                  aria-label={`Show ${label}`}
                  aria-current={i === index ? 'true' : undefined}
                  onClick={() => select(i)}
                  className={`shrink-0 overflow-hidden rounded-lg border-2 ${i === index ? 'border-accent' : 'border-transparent'} ${focusRing}`}
                >
                  <ItemImage render={v} alt={label} aspectRatio="thumbnail-lg" />
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
