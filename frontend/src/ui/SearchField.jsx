import { forwardRef, useId, useImperativeHandle, useRef } from 'react'
import { Search, X } from 'lucide-react'
import { focusRing } from './focusRing'

// Search box with a clear button. Escape clears. label is read by screen
// readers and is the placeholder unless one is given. An onKeyDown passed in
// runs first; calling preventDefault there keeps Escape from clearing (the
// site search uses Escape to close its results first). The ref is the input.
const SearchField = forwardRef(function SearchField(
  { label, value, onChange, onKeyDown, placeholder, className = '', ...rest },
  ref,
) {
  const id = useId()
  const input = useRef(null)
  useImperativeHandle(ref, () => input.current)

  function clear() {
    onChange('')
    input.current?.focus()
  }

  return (
    <div className={`relative ${className}`}>
      <label htmlFor={id} className="sr-only">{label}</label>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted" />
      <input
        ref={input}
        id={id}
        type="search"
        value={value}
        placeholder={placeholder ?? label}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          onKeyDown?.(e)
          if (e.defaultPrevented) return
          if (e.key === 'Escape' && value) {
            e.preventDefault()
            onChange('')
          }
        }}
        className={`min-h-11 w-full rounded-lg border border-line bg-surface-card pl-10 pr-11 text-base text-ink placeholder:text-ink-muted [&::-webkit-search-cancel-button]:appearance-none ${focusRing}`}
        {...rest}
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={clear}
          className={`absolute right-0 top-0 inline-flex h-11 w-11 items-center justify-center rounded-lg text-ink-muted hover:text-ink ${focusRing}`}
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
      )}
    </div>
  )
})

export default SearchField
