import { useEffect, useState } from 'react'

// A render on the studio floor (.studio-floor in index.css: soft gradients
// from the theme tokens, no hard edges). Size comes from className. If there
// is no render, or it fails to load, the object's name sits on the floor.
// The image fills a box pinned to the stage's inner edges (object-contain
// keeps its shape), so it has a size before it loads and lazy loading can see
// it. Left in the grid flow, a loaded square render set the row's height,
// overflowed the stage and sat low. priority loads it at once: use it for the
// main render above the fold.
// compact: a thumbnail-sized stage, so the fallback name is set small.
export default function Stage({ src, name, priority = false, compact = false, className = '', imgClassName = '' }) {
  const [failedSrc, setFailedSrc] = useState(null)
  const showImage = src && failedSrc !== src

  useEffect(() => {
    if (!src) console.warn(`Stage: no render for "${name}"`)
  }, [src, name])

  return (
    <div className={`studio-floor relative grid place-items-center overflow-hidden rounded-2xl p-4 ${className}`}>
      {showImage ? (
        <div className="absolute inset-4">
          <img
            src={src}
            alt={name}
            loading={priority ? 'eager' : 'lazy'}
            fetchpriority={priority ? 'high' : 'auto'}
            decoding="async"
            onError={() => {
              console.warn(`Stage: render failed to load for "${name}"`)
              setFailedSrc(src)
            }}
            className={`h-full w-full object-contain drop-shadow-xl ${imgClassName}`}
          />
        </div>
      ) : (
        <span className={`text-center text-ink-muted ${compact ? 'line-clamp-3 break-words text-sm' : 'px-4 font-wide text-xl'}`}>{name}</span>
      )}
    </div>
  )
}
