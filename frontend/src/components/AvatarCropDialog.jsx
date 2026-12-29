import { useCallback, useEffect, useState } from 'react'
import Cropper from 'react-easy-crop'
import { Check, RotateCcw, ZoomIn } from 'lucide-react'
import Dialog from '../ui/Dialog'
import Button from '../ui/Button'

const OUTPUT_SIZE = 512
const OUTPUT_MIME = 'image/webp'
const OUTPUT_QUALITY = 0.85

async function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

async function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

async function cropToBlob(imageSrc, pixelCrop, rotation = 0) {
  const image = await loadImage(imageSrc)
  const canvas = document.createElement('canvas')
  canvas.width = OUTPUT_SIZE
  canvas.height = OUTPUT_SIZE
  const ctx = canvas.getContext('2d')

  // If rotating, translate to center of canvas, rotate, then draw centered on crop
  if (rotation !== 0) {
    const scratch = document.createElement('canvas')
    const sx = Math.max(image.width, image.height) * 2
    scratch.width = sx
    scratch.height = sx
    const sctx = scratch.getContext('2d')
    sctx.translate(sx / 2, sx / 2)
    sctx.rotate((rotation * Math.PI) / 180)
    sctx.drawImage(image, -image.width / 2, -image.height / 2)

    ctx.drawImage(
      scratch,
      (sx - image.width) / 2 + pixelCrop.x,
      (sx - image.height) / 2 + pixelCrop.y,
      pixelCrop.width,
      pixelCrop.height,
      0,
      0,
      OUTPUT_SIZE,
      OUTPUT_SIZE,
    )
  } else {
    ctx.drawImage(
      image,
      pixelCrop.x,
      pixelCrop.y,
      pixelCrop.width,
      pixelCrop.height,
      0,
      0,
      OUTPUT_SIZE,
      OUTPUT_SIZE,
    )
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Canvas export failed'))),
      OUTPUT_MIME,
      OUTPUT_QUALITY,
    )
  })
}

/**
 * Picture cropping dialog (Account picture, character backups).
 *
 * Props:
 *   open        — boolean
 *   file        — File (JPEG/PNG/WebP)
 *   onCancel    — () => void
 *   onSave      — (croppedFile: File, previewDataUrl: string) => void
 *   title?      — optional heading
 *   aspectRatio? — default 1 (square)
 */
export default function AvatarCropDialog({ open, file, onCancel, onSave, title = 'Crop headshot', aspectRatio = 1 }) {
  const [imageSrc, setImageSrc] = useState(null)
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!open || !file) {
      setImageSrc(null)
      setCrop({ x: 0, y: 0 })
      setZoom(1)
      setRotation(0)
      setCroppedAreaPixels(null)
      setError(null)
      return
    }
    let cancelled = false
    readFileAsDataUrl(file)
      .then((src) => { if (!cancelled) setImageSrc(src) })
      .catch((err) => { if (!cancelled) setError(err.message) })
    return () => { cancelled = true }
  }, [open, file])

  const onCropComplete = useCallback((_area, areaPixels) => {
    setCroppedAreaPixels(areaPixels)
  }, [])

  const handleSave = async () => {
    if (!imageSrc || !croppedAreaPixels) return
    setSaving(true)
    setError(null)
    try {
      const blob = await cropToBlob(imageSrc, croppedAreaPixels, rotation)
      const cropped = new File([blob], 'headshot.webp', { type: OUTPUT_MIME })
      const previewUrl = URL.createObjectURL(blob)
      onSave(cropped, previewUrl)
    } catch (err) {
      setError(err.message || 'Failed to crop image')
    } finally {
      setSaving(false)
    }
  }

  // Kit Dialog (plan 58): theme colours, focus kept inside, Escape closes.
  // The crop stage stays black in both themes so the picture reads true.
  return (
    <Dialog title={title} open={open} onOpenChange={(next) => { if (!next) onCancel() }} sheetOnPhone>
      <div className="relative mt-4 aspect-square w-full overflow-hidden rounded-lg bg-black">
        {imageSrc && (
          <Cropper
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            rotation={rotation}
            aspect={aspectRatio}
            cropShape="round"
            showGrid={false}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onRotationChange={setRotation}
            onCropComplete={onCropComplete}
            objectFit="contain"
          />
        )}
      </div>

      <div className="mt-4 space-y-3">
        <label className="flex min-h-11 items-center gap-3 text-sm text-ink-muted">
          <ZoomIn aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span className="w-14 shrink-0">Zoom</span>
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(parseFloat(e.target.value))}
            className="flex-1 cursor-pointer accent-accent"
          />
          <span className="w-12 text-right text-ink">{zoom.toFixed(2)}×</span>
        </label>

        <label className="flex min-h-11 items-center gap-3 text-sm text-ink-muted">
          <RotateCcw aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span className="w-14 shrink-0">Rotate</span>
          <input
            type="range"
            min={-180}
            max={180}
            step={1}
            value={rotation}
            onChange={(e) => setRotation(parseInt(e.target.value, 10))}
            className="flex-1 cursor-pointer accent-accent"
          />
          <span className="w-12 text-right text-ink">{rotation}°</span>
        </label>

        {error && <p role="alert" className="text-sm text-ink">{error}</p>}

        <p className="text-sm text-ink-muted">Exported as {OUTPUT_SIZE}×{OUTPUT_SIZE} WebP</p>
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onCancel}>Cancel</Button>
          <Button onClick={handleSave} disabled={!croppedAreaPixels || saving}>
            <Check aria-hidden="true" className="h-4 w-4" />
            {saving ? 'Saving…' : 'Save headshot'}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
