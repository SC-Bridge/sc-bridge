import { useEffect, useState } from 'react'

// A render on the studio floor (.studio-floor in index.css: soft gradients
// from the theme tokens, no hard edges). Size comes from className. If there
// is no render, or it fails to load, the object's name sits on the floor.
// The image fills a box pinned to the stage's inner edges. Left in the grid
// flow, a loaded square render set the row's height, overflowed the stage and
// sat low. The box also gives the image a size before it loads, so lazy
// loading can see it. priority loads it at once: use it for the main render
// above the fold.
// Renders are square with the ship across the full width and empty space
// above and below, so object-cover keeps the ship at stage width and crops
// that space evenly. The tallest ships (about 1 in 11) lose a little top and
// bottom on a 4:3 stage.
// fit="width": the render at stage width whatever its shape. Most ship
// renders are wider than 4:3, and cover would cut off both ends of the ship;
// a taller render is still cropped evenly top and bottom. The detail stage
// uses it.
// fit="contain": the whole render, never cropped, centred on the floor. Item
// renders are square and often tall (helmets, glasses, backpacks), so cover
// would cut them off on a wide stage.
// compact: a thumbnail-sized stage (about 2:1 inside its padding). Cover would
// cut most ships there, so it shows the whole render and sets the fallback
// name small.
function imageFit(fit, compact) {
  if (fit === 'width') return 'h-auto w-full'
  if (fit === 'contain') return 'h-full w-full object-contain'
  return `h-full w-full ${compact ? 'object-contain' : 'object-cover'}`
}

export default function Stage({ src, name, priority = false, compact = false, fit = 'cover', className = '', imgClassName = '' }) {
  const [failedSrc, setFailedSrc] = useState(null)
  const showImage = src && failedSrc !== src

  useEffect(() => {
    if (!src) console.warn(`Stage: no render for "${name}"`)
  }, [src, name])

  return (
    <div className={`studio-floor relative grid place-items-center overflow-hidden rounded-2xl p-4 ${className}`}>
      {showImage ? (
        <div className={`absolute inset-4 ${fit === 'width' ? 'flex items-center overflow-hidden' : ''}`}>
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
            className={`${imageFit(fit, compact)} drop-shadow-xl ${imgClassName}`}
          />
        </div>
      ) : (
        <span className={`text-center text-ink-muted ${compact ? 'line-clamp-3 break-words text-sm' : 'px-4 font-wide text-xl'}`}>{name}</span>
      )}
    </div>
  )
}
