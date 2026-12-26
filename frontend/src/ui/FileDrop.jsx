import { useId, useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import { buttonClass } from './Button'

// Pick a file: a visible label, a "Choose a file" button (the native file
// input, so it works with the keyboard and screen readers) and an area a file
// can be dropped on. accept limits the picker (".chf"); dropped files are
// passed on as they are, so the caller checks them. fileName shows the file
// already chosen; hint is one line under the label.
export default function FileDrop({ label, accept, fileName, hint, onFile, className = '' }) {
  const id = useId()
  const hintId = `${id}-hint`
  const [over, setOver] = useState(false)
  const depth = useRef(0)

  const stop = (e) => { e.preventDefault(); e.stopPropagation() }
  const drop = (e) => {
    stop(e)
    depth.current = 0
    setOver(false)
    const file = e.dataTransfer?.files?.[0]
    if (file) onFile(file)
  }

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <span id={`${id}-label`} className="text-sm text-ink-muted">{label}</span>
      {hint && <span id={hintId} className="text-sm text-ink-muted">{hint}</span>}
      <div
        data-testid="file-drop"
        onDragEnter={(e) => { stop(e); depth.current += 1; setOver(true) }}
        onDragLeave={(e) => { stop(e); depth.current -= 1; if (depth.current <= 0) setOver(false) }}
        onDragOver={stop}
        onDrop={drop}
        className={`flex flex-wrap items-center gap-3 rounded-lg border border-dashed p-4 ${over ? 'border-accent bg-surface-raised' : 'border-line bg-surface-card'}`}
      >
        <input
          id={id}
          type="file"
          accept={accept}
          aria-labelledby={`${id}-label`}
          aria-describedby={hint ? hintId : undefined}
          className="peer sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) onFile(file)
            e.target.value = ''
          }}
        />
        <label htmlFor={id} className={`${buttonClass('secondary')} cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-surface-page`}>
          <Upload className="h-4 w-4" aria-hidden="true" />
          Choose a file
        </label>
        <span className="min-w-0 break-words text-base text-ink-muted">
          {fileName ? <span className="text-ink">{fileName}</span> : 'or drop it here'}
        </span>
      </div>
    </div>
  )
}
